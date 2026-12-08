"""Convert the bundled Blender FBX mesh to p5's OBJ format, preserving its UVs."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
data = (ROOT / 'assets/mjolnir_low.fbx').read_bytes()
assert data.startswith(b'Kaydara FBX Binary'), 'Expected a binary FBX'
wide = struct.unpack_from('<I', data, 23)[0] >= 7500
header, header_size = ('<QQQB', 25) if wide else ('<IIIB', 13)


def read_node(offset):
    end, count, _, name_size = struct.unpack_from(header, data, offset)
    offset += header_size
    if not end:
        return None, offset
    name = data[offset:offset + name_size].decode()
    offset += name_size
    props = []
    for _ in range(count):
        kind = chr(data[offset])
        offset += 1
        if kind in 'YCIFDL':
            fmt = '<' + dict(Y='h', C='?', I='i', F='f', D='d', L='q')[kind]
            value = struct.unpack_from(fmt, data, offset)[0]
            offset += struct.calcsize(fmt)
        elif kind in 'fdlibc':
            length, compressed, size = struct.unpack_from('<III', data, offset)
            offset += 12
            raw = data[offset:offset + size]
            offset += size
            if compressed:
                raw = zlib.decompress(raw)
            fmt = dict(f='f', d='d', l='q', i='i', b='b', c='b')[kind]
            value = struct.unpack('<' + str(length) + fmt, raw)
        elif kind in 'SR':
            size = struct.unpack_from('<I', data, offset)[0]
            offset += 4
            value = data[offset:offset + size]
            offset += size
            if kind == 'S':
                value = value.decode(errors='replace')
        else:
            raise ValueError(f'Unsupported FBX property: {kind}')
        props.append(value)
    children = []
    while offset < end - header_size:
        child, offset = read_node(offset)
        if child:
            children.append(child)
    return (name, props, children), end


def find(node, name):
    if node[0] == name:
        return node
    for child in node[2]:
        result = find(child, name)
        if result:
            return result


nodes, offset = [], 27
while offset < len(data):
    node, offset = read_node(offset)
    if not node:
        break
    nodes.append(node)
root = ('Root', [], nodes)
mesh = find(root, 'Geometry')
vertices = find(mesh, 'Vertices')[1][0]
indices = find(mesh, 'PolygonVertexIndex')[1][0]
uv = find(mesh, 'UV')[1][0]
uv_indices = find(mesh, 'UVIndex')[1][0]
normals = find(mesh, 'Normals')[1][0]
assert len(normals) == len(indices) * 3
points = list(zip(vertices[::3], vertices[1::3], vertices[2::3]))
bounds = [(min(p[i] for p in points), max(p[i] for p in points)) for i in range(3)]
print('Source bounds:', bounds)
# Blender Z is up. p5 Y is down. Normalize to a unit-tall model.
height = bounds[2][1] - bounds[2][0]
center = [(lo + hi) / 2 for lo, hi in bounds]
lines = ['# Converted from mjolnir_low.fbx; texture: T_mjolnir_hammer_D.png']
for x, y, z in points:
    lines.append(f'v {(x-center[0])/height:.8f} {-(z-center[2])/height:.8f} {(y-center[1])/height:.8f}')
for u, v in zip(uv[::2], uv[1::2]):
    lines.append(f'vt {u:.8f} {v:.8f}')
for x, y, z in zip(normals[::3], normals[1::3], normals[2::3]):
    lines.append(f'vn {x:.8f} {-z:.8f} {y:.8f}')
polygon, triangles = [], 0
for corner, index in enumerate(indices):
    vertex = (-index - 1 if index < 0 else index) + 1
    polygon.append(f'{vertex}/{uv_indices[corner]+1}/{corner+1}')
    if index < 0:
        for i in range(1, len(polygon) - 1):
            lines.append(f'f {polygon[0]} {polygon[i]} {polygon[i+1]}')
            triangles += 1
        polygon = []
assert not polygon
target = ROOT / 'assets/mjolnir.obj'
target.write_text('\n'.join(lines) + '\n')
print(f'{target.name}: {len(points)} vertices, {triangles} triangles')
