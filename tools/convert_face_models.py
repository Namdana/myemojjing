"""Convert the face-tracking AR models to p5's OBJ format.

얼굴 추적 좌표(FaceTracker.pose)에 맞춰 정규화한다.
- 원점: 두 눈 사이, +x 오른쪽, +y 아래(p5), +z 카메라 쪽
- 크기: pose.width(눈 사이 거리 x 2.3)를 1로 본다.

sunglasses_8bit.fbx  -> sunglasses_8bit.obj + sunglasses-8bit-texture.png (검정/흰색 2색)
SM_Spiderman_Mask_low.obj -> spiderman_mask.obj (텍스처: spiderman-mask-texture.jpg)

spiderman-mask-texture.jpg는 2048px 16bit 원본(T_Spiderman_Mask.png, 11MB)을 웹용으로 줄인 것:
  sips -s format jpeg -s formatOptions 85 -Z 1024 assets/T_Spiderman_Mask.png --out assets/spiderman-mask-texture.jpg
"""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'


# ── FBX (binary) ──────────────────────────────────────────────────────
def parse_fbx(data):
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

    nodes, offset = [], 27
    while offset < len(data):
        node, offset = read_node(offset)
        if not node:
            break
        nodes.append(node)
    return nodes


def child(node, name):
    return next(c for c in node[2] if c[0] == name)


def fbx_meshes(path):
    """Return {model name: (points, polygons[[vertex index, ...]], normals per corner)}."""
    nodes = parse_fbx(path.read_bytes())
    objects = next(n for n in nodes if n[0] == 'Objects')
    connections = next(n for n in nodes if n[0] == 'Connections')
    models = {c[1][0]: c[1][1].split('\x00')[0] for c in objects[2] if c[0] == 'Model'}
    geometry_owner = {c[1][1]: c[1][2] for c in connections[2]}
    meshes = {}
    for geometry in (c for c in objects[2] if c[0] == 'Geometry'):
        vertices = child(geometry, 'Vertices')[1][0]
        indices = child(geometry, 'PolygonVertexIndex')[1][0]
        normals = child(child(geometry, 'LayerElementNormal'), 'Normals')[1][0]
        assert len(normals) == len(indices) * 3
        points = list(zip(vertices[::3], vertices[1::3], vertices[2::3]))
        corner_normals = list(zip(normals[::3], normals[1::3], normals[2::3]))
        polygons, polygon = [], []
        for corner, index in enumerate(indices):
            polygon.append((-index - 1 if index < 0 else index, corner))
            if index < 0:
                polygons.append(polygon)
                polygon = []
        meshes[models[geometry_owner[geometry[1][0]]]] = (points, polygons, corner_normals)
    return meshes


def write_png(path, pixels, width, height):
    rows = b''.join(b'\x00' + bytes(sum(pixels[y * width:(y + 1) * width], ())) for y in range(height))
    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


def convert_8bit_sunglasses():
    meshes = fbx_meshes(ASSETS / 'sunglasses_8bit.fbx')
    black = meshes['black_mesh'][0]
    # FBX: Y up, +Z front. 렌즈 앞면을 z=0, 테 가로폭을 1로 맞춘다 (오렌지 선글라스와 같은 기준).
    bounds = [(min(p[i] for p in black), max(p[i] for p in black)) for i in range(3)]
    width = bounds[0][1] - bounds[0][0]
    cx, cy, front = (bounds[0][0] + bounds[0][1]) / 2, (bounds[1][0] + bounds[1][1]) / 2, bounds[2][1]
    # 4x1 텍스처: 왼쪽 절반 검정, 오른쪽 절반 흰색. 가장자리 보간을 피하려고 칸 가운데를 찍는다.
    uv = {'black_mesh': (0.125, 0.5), 'white_mesh': (0.875, 0.5)}
    lines = ['# Converted from sunglasses_8bit.fbx by tools/convert_face_models.py; texture: sunglasses-8bit-texture.png',
             'vt 0.125 0.5', 'vt 0.875 0.5']
    faces, base_v, base_n, triangles = [], 0, 0, 0
    for name in ('black_mesh', 'white_mesh'):
        points, polygons, normals = meshes[name]
        for x, y, z in points:
            lines.append(f'v {(x-cx)/width:.6f} {-(y-cy)/width:.6f} {(z-front)/width:.6f}')
        for x, y, z in normals:
            lines.append(f'vn {x:.6f} {-y:.6f} {z:.6f}')
        t = 1 if name == 'black_mesh' else 2
        for polygon in polygons:
            corners = [f'{base_v+v+1}/{t}/{base_n+c+1}' for v, c in polygon]
            for i in range(1, len(corners) - 1):
                faces.append(f'f {corners[0]} {corners[i]} {corners[i+1]}')
                triangles += 1
        base_v += len(points)
        base_n += len(normals)
    target = ASSETS / 'sunglasses_8bit.obj'
    target.write_text('\n'.join(lines + faces) + '\n')
    write_png(ASSETS / 'sunglasses-8bit-texture.png', [(20, 20, 22)] * 2 + [(245, 245, 245)] * 2, 4, 1)
    print(f'{target.name}: {base_v} vertices, {triangles} triangles')


def convert_spiderman_mask():
    source = (ASSETS / 'SM_Spiderman_Mask_low.obj').read_text().splitlines()
    vertices = [tuple(map(float, l.split()[1:4])) for l in source if l.startswith('v ')]
    texcoords = [tuple(map(float, l.split()[1:3])) for l in source if l.startswith('vt ')]
    normals = [tuple(map(float, l.split()[1:4])) for l in source if l.startswith('vn ')]
    faces = [l.split()[1:] for l in source if l.startswith('f ')]
    # 텍스처에서 눈 구멍 가운데는 u≈0.375/0.625, v≈0.5. 그 UV를 가진 점들로 눈 위치를 잡는다.
    corners = {}
    for face in faces:
        for corner in face:
            v, t = (int(n) - 1 for n in corner.split('/')[:2])
            corners[v] = t
    eye_points = [(vertices[v], texcoords[t]) for v, t in corners.items()
                  if abs(texcoords[t][1] - .5) < .13 and .03 < abs(texcoords[t][0] - .5) < .22]

    def fit(axis, uv_axis, at):  # 눈 주변 점들로 UV→좌표 직선을 맞춰, 눈 가운데 UV의 위치를 구한다.
        xs = [abs(t[uv_axis] - .5) if uv_axis == 0 else t[1] for _, t in eye_points]
        ys = [abs(p[axis]) if axis == 0 else p[axis] for p, _ in eye_points]
        mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
        slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
        return my + slope * (at - mx)

    eye_x, eye_y = fit(0, 0, .125), fit(1, 1, .5)
    eye_z = sum(p[2] for p, _ in eye_points) / len(eye_points)
    # 3ds Max: Y up, +Z front. 눈 사이 거리 x 2.3 = 1 (FaceTracker.pose.width와 같은 기준)
    scale = 1 / (eye_x * 2 * 2.3)
    lines = ['# Converted from SM_Spiderman_Mask_low.obj by tools/convert_face_models.py; texture: spiderman-mask-texture.jpg']
    lines += [f'v {x*scale:.6f} {-(y-eye_y)*scale:.6f} {(z-eye_z)*scale:.6f}' for x, y, z in vertices]
    lines += [f'vt {u:.6f} {v:.6f}' for u, v in texcoords]
    lines += [f'vn {x:.6f} {-y:.6f} {z:.6f}' for x, y, z in normals]
    triangles = 0
    for face in faces:
        for i in range(1, len(face) - 1):
            lines.append(f'f {face[0]} {face[i]} {face[i+1]}')
            triangles += 1
    target = ASSETS / 'spiderman_mask.obj'
    target.write_text('\n'.join(lines) + '\n')
    print(f'{target.name}: {len(vertices)} vertices, {triangles} triangles, eye y={eye_y:.2f} half-gap={eye_x:.2f}')


if __name__ == '__main__':
    convert_8bit_sunglasses()
    convert_spiderman_mask()
