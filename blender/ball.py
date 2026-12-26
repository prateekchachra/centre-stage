"""Renders one loop of a spinning felt tennis ball for the loading screen. Usage: blender -b -P ball.py -- <frames folder>"""
import bpy, math, sys, addon_utils
from mathutils import Vector
OUT = sys.argv[-1]; N = 24
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
s = bpy.context.scene
bpy.ops.mesh.primitive_uv_sphere_add(segments=192, ring_count=128, radius=1); ball = bpy.context.object; bpy.ops.object.shade_smooth()
a = .75 # the seam: one closed curve that divides the ball into two identical halves. Below about .7 it would cross itself, which no real ball's does
seam = [Vector((a * math.cos(t) + (1 - a) * math.cos(3 * t), a * math.sin(t) - (1 - a) * math.sin(3 * t), 2 * math.sqrt(a * (1 - a)) * math.sin(2 * t))).normalized() for t in [i / 900 * math.tau for i in range(900)]]
from mathutils.kdtree import KDTree
kd = KDTree(len(seam)); [kd.insert(p, i) for i, p in enumerate(seam)]; kd.balance()
at = ball.data.attributes.new('seam', 'FLOAT', 'POINT'); vg = ball.vertex_groups.new(name='felt')
for v in ball.data.vertices:
    d = kd.find(v.co.normalized())[2]; at.data[v.index].value = max(0, min(1, (.075 - d) / .015)); vg.add([v.index], max(0, min(1, (d - .075) / .02)), 'REPLACE'); v.co *= 1 - .022 * math.exp(-(d / .045) ** 2)
def mat(n): m = bpy.data.materials.new(n); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links
m, n, l = mat('skin'); p = n['Principled BSDF']; at_n = n.new('ShaderNodeAttribute'); at_n.attribute_name = 'seam'; mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.66, .78, .05, 1); mx.inputs[7].default_value = (.82, .82, .74, 1)
l.new(at_n.outputs['Fac'], mx.inputs[0]); l.new(mx.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .8; ball.data.materials.append(m)
h, n, l = mat('felt'); p = n['Principled BSDF']; p.inputs['Base Color'].default_value = (.74, .86, .06, 1); p.inputs['Roughness'].default_value = .85; p.inputs['Sheen Weight'].default_value = .5; ball.data.materials.append(h)
ps = ball.modifiers.new('fuzz', 'PARTICLE_SYSTEM').particle_system; q = ps.settings; q.type = 'HAIR'; q.count = 90000; q.hair_length = .026; q.material = 2; q.child_type = 'INTERPOLATED'; q.rendered_child_count = 4; q.roughness_1 = .05; q.roughness_2 = .09; q.roughness_endpoint = .03; q.brownian_factor = .035; q.root_radius = .22; q.tip_radius = .1; q.radius_scale = .02; ps.vertex_group_density = 'felt'
for name, e, rot, size in (('key', 900, (.7, .15, .6), 2.5), ('rim', 500, (-.9, .3, 2.4), 3), ('fill', 120, (1.2, 0, -1.1), 5)):
    L = bpy.data.lights.new(name, 'AREA'); L.energy = e; L.size = size; o = bpy.data.objects.new(name, L); o.rotation_euler = rot; s.collection.objects.link(o); o.location = o.rotation_euler.to_matrix() @ Vector((0, 0, 6))
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .6
c = bpy.data.cameras.new('c'); c.lens = 85; co = bpy.data.objects.new('c', c); s.collection.objects.link(co); co.location = (0, -5.6, .5); co.rotation_euler = (Vector((0, 0, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler(); s.camera = co
addon_utils.enable('cycles'); s.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); s.cycles.device = 'GPU'; s.cycles.samples = 40; s.cycles.use_denoising = True
s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 320; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'AgX'; ball.rotation_mode = 'AXIS_ANGLE'
for i in range(N): ball.rotation_axis_angle = (i / N * math.tau, 1, .28, .35); s.render.filepath = f'{OUT}/ball{i:02d}.png'; bpy.ops.render.render(write_still=True)
