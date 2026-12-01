function criarCena3D(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true });
  if (!gl) return null;

  const vertexSource = `
    attribute vec3 aPosition, aNormal;
    uniform mat4 uWorld, uViewProjection;
    uniform mat3 uNormalMatrix;
    varying vec3 vPosition, vNormal, vLocal;
    void main() {
      vec4 world = uWorld * vec4(aPosition, 1.0);
      vPosition = world.xyz;
      vNormal = uNormalMatrix * aNormal;
      vLocal = aPosition;
      gl_Position = uViewProjection * world;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform vec3 uColor, uEye;
    uniform bool uShadow;
    varying vec3 vPosition, vNormal, vLocal;
    void main() {
      if (uShadow) {
        float r = length(vLocal.xz);
        float shade = 0.19 * (1.0 - smoothstep(0.18, 1.0, r));
        gl_FragColor = vec4(0.30, 0.19, 0.13, shade);
        return;
      }
      vec3 normal = normalize(vNormal);
      vec3 light = normalize(vec3(-0.6, 1.0, 0.65));
      vec3 fill = normalize(vec3(0.8, 0.45, -0.65));
      vec3 view = normalize(uEye - vPosition);
      float ambient = mix(0.60, 0.85, 0.5 + 0.5 * normal.y);
      float diffuse = 0.26 * max(dot(normal, light), 0.0);
      float bounce = 0.17 * max(dot(normal, fill), 0.0);
      float shine = 0.09 * pow(max(dot(normal, normalize(light + view)), 0.0), 32.0);
      float contact = mix(0.87, 1.0, smoothstep(0.0, 0.48, vPosition.y));
      vec3 color = uColor * (ambient + diffuse + bounce) * contact + shine;
      gl_FragColor = vec4(color, 1.0);
    }
  `;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const positionAttribute = gl.getAttribLocation(program, 'aPosition');
  const normalAttribute = gl.getAttribLocation(program, 'aNormal');
  const uniforms = Object.fromEntries(['World', 'NormalMatrix', 'ViewProjection', 'Eye', 'Color', 'Shadow']
    .map(name => [name, gl.getUniformLocation(program, `u${name}`)]));
  gl.enableVertexAttribArray(positionAttribute);
  gl.enableVertexAttribArray(normalAttribute);
  gl.clearColor(1, 1, 1, 1);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  function upload(target, data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buffer;
  }

  function geometry(positions, indices, normals = calculateNormals(positions, indices)) {
    if (positions.length / 3 > 65536) throw new Error('A malha excede o limite de vértices.');
    return {
      positions: upload(gl.ARRAY_BUFFER, new Float32Array(positions)),
      normals: upload(gl.ARRAY_BUFFER, new Float32Array(normals)),
      indices: upload(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices)),
      count: indices.length,
    };
  }

  const sphere = (() => {
    const positions = [];
    const indices = [];
    const rows = 22;
    const sides = 32;
    for (let row = 0; row <= rows; row++) {
      const latitude = row * Math.PI / rows;
      for (let side = 0; side <= sides; side++) {
        const longitude = side * 2 * Math.PI / sides;
        positions.push(Math.sin(latitude) * Math.cos(longitude), Math.cos(latitude), Math.sin(latitude) * Math.sin(longitude));
        if (row === rows || side === sides) continue;
        const first = row * (sides + 1) + side;
        const nextRow = first + sides + 1;
        indices.push(first, first + 1, nextRow, first + 1, nextRow + 1, nextRow);
      }
    }
    return geometry(positions, indices, positions);
  })();

  function group(parent, { position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    const node = { parent, position: [...position], rotation: [...rotation], scale: [...scale], visible: true, children: [] };
    parent?.children.push(node);
    return node;
  }

  function drawable(parent, options, shape) {
    const node = group(parent, options);
    const color = Number.parseInt(options.color.slice(1), 16);
    node.color = [color >> 16, (color >> 8) & 255, color & 255].map(channel => channel / 255);
    node.shape = shape;
    return node;
  }

  const api = {
    group,
    ellipsoid: (parent, options) => drawable(parent, options, sphere),
    mesh: (parent, options) => drawable(parent, options, geometry(options.positions, options.indices, options.normals)),
  };
  const scene = group();
  const shadow = api.mesh(null, {
    position: [0.05, 0, 0], scale: [2.7, 1, 1.28], color: '#ffffff',
    positions: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1],
    indices: [0, 2, 1, 0, 3, 2],
  });
  const eye = [-5.35, 2.94, 6.12];
  const target = [-0.22, 1.14, 0.1];
  const view = lookAt(eye, target);
  const distance = Math.hypot(...subtract(eye, target));
  let halfWidth = 2.85 / distance;
  let viewProjection;
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  gl.uniform3fv(uniforms.Eye, eye);

  function resize() {
    const border = canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(border.width * density));
    const height = Math.max(1, Math.round(border.height * density));
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    updateProjection();
  }

  function updateProjection() {
    const halfHeight = halfWidth * canvas.height / canvas.width;
    viewProjection = multiply(perspective(halfWidth, halfHeight), view);
    gl.uniformMatrix4fv(uniforms.ViewProjection, false, viewProjection);
  }

  function draw(node, parentWorld) {
    if (!node.visible) return;
    const world = multiply(parentWorld, transform(node));
    if (node.shape) {
      const { positions, normals, indices, count } = node.shape;
      gl.uniformMatrix4fv(uniforms.World, false, world);
      gl.uniformMatrix3fv(uniforms.NormalMatrix, false, normalMatrix(world));
      gl.uniform3fv(uniforms.Color, node.color);
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      gl.vertexAttribPointer(positionAttribute, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, normals);
      gl.vertexAttribPointer(normalAttribute, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    for (const child of node.children) draw(child, world);
  }

  function render(x = 0, z = 0, heading = 0) {
    const framing = (2.85 + 1.15 * Math.hypot(x, z)) / distance;
    if (framing !== halfWidth) {
      halfWidth = framing;
      updateProjection();
    }
    shadow.position[0] = x + .05 * Math.cos(heading);
    shadow.position[2] = z - .05 * Math.sin(heading);
    shadow.rotation[1] = heading;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.uniform1i(uniforms.Shadow, 1);
    draw(shadow, identity);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1i(uniforms.Shadow, 0);
    draw(scene, identity);
  }

  function screenRay(clientX, clientY) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = (2 * (clientX - left) / width - 1) * halfWidth;
    const y = (1 - 2 * (clientY - top) / height) * halfWidth * canvas.height / canvas.width;
    return [0, 4, 8].map(i => view[i] * x + view[i + 1] * y - view[i + 2]);
  }

  function acerta({ node, center, radii }, clientX, clientY) {
    const direction = screenRay(clientX, clientY);
    const world = worldTransform(node);

    const inverseTranspose = normalMatrix(world);
    const relativeEye = subtract(eye, world.subarray(12, 15));
    const origin = radii.map((radius, i) => (dot(inverseTranspose.subarray(i * 3, i * 3 + 3), relativeEye) - center[i]) / radius);
    const ray = radii.map((radius, i) => dot(inverseTranspose.subarray(i * 3, i * 3 + 3), direction) / radius);
    const along = dot(origin, ray);
    const discriminant = along * along - dot(ray, ray) * (dot(origin, origin) - 1);
    return discriminant >= 0 && -along + Math.sqrt(discriminant) >= 0;
  }

  function worldTransform(node) {
    let world = transform(node);
    for (let parent = node.parent; parent; parent = parent.parent) world = multiply(transform(parent), world);
    return world;
  }

  function projeta({ node, center: [x, y, z] }) {
    const localToClip = multiply(viewProjection, worldTransform(node));
    const clip = index => localToClip[index] * x + localToClip[index + 4] * y + localToClip[index + 8] * z + localToClip[index + 12];
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const depth = clip(3);
    return [left + width * (1 + clip(0) / depth) / 2, top + height * (1 - clip(1) / depth) / 2];
  }

  function pontoNoChao(clientX, clientY) {
    const ray = screenRay(clientX, clientY);
    const range = ray[1] < 0 ? Math.min(distance * 2.2, -eye[1] / ray[1]) : distance * 2.2;
    return [eye[0] + ray[0] * range, eye[2] + ray[2] * range];
  }

  return { api, scene, resize, render, acerta, pontoNoChao, projeta };
}

function subtract(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function normalize(vector) {
  const length = Math.hypot(...vector) || 1;
  return vector.map(axis => axis / length);
}

function calculateNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const offsets = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const [a, b, c] = offsets.map(offset => positions.slice(offset, offset + 3));
    const face = cross(subtract(b, a), subtract(c, a));
    for (const offset of offsets) {
      for (let axis = 0; axis < 3; axis++) normals[offset + axis] += face[axis];
    }
  }
  for (let i = 0; i < normals.length; i += 3) normals.set(normalize(normals.subarray(i, i + 3)), i);
  return normals;
}

function transform({ position: [x, y, z], rotation: [rx, ry, rz], scale: [sx, sy, sz] }) {
  const a = Math.cos(rx), b = Math.sin(rx);
  const c = Math.cos(ry), d = Math.sin(ry);
  const e = Math.cos(rz), f = Math.sin(rz);
  return new Float32Array([
    e * c * sx, f * c * sx, -d * sx, 0,
    (e * d * b - f * a) * sy, (f * d * b + e * a) * sy, c * b * sy, 0,
    (e * d * a + f * b) * sz, (f * d * a - e * b) * sz, c * a * sz, 0,
    x, y, z, 1,
  ]);
}

function multiply(a, b) {
  const result = new Float32Array(16);
  for (let column = 0; column < 16; column += 4) {
    for (let row = 0; row < 4; row++) {
      result[column + row] = a[row] * b[column] + a[row + 4] * b[column + 1] + a[row + 8] * b[column + 2] + a[row + 12] * b[column + 3];
    }
  }
  return result;
}

function normalMatrix(world) {
  const first = Array.from(world.subarray(0, 3));
  const second = Array.from(world.subarray(4, 7));
  const third = Array.from(world.subarray(8, 11));
  const a = cross(second, third);
  const b = cross(third, first);
  const c = cross(first, second);
  const determinant = dot(first, a) || 1;
  return new Float32Array([...a, ...b, ...c].map(value => value / determinant));
}

function lookAt(eye, target) {
  const back = normalize(subtract(eye, target));
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  return new Float32Array([
    right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ]);
}

function perspective(halfWidth, halfHeight) {
  const near = 0.1;
  const far = 40;
  return new Float32Array([
    1 / halfWidth, 0, 0, 0, 0, 1 / halfHeight, 0, 0,
    0, 0, (near + far) / (near - far), -1, 0, 0, 2 * near * far / (near - far), 0,
  ]);
}
