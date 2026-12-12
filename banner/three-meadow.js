// Static botanical close-up: two hand-built weeds, not a mass-instanced meadow.
// Leaf surfaces are sampled once into tiny point splats and composited through a
// 2px nearest-neighbor pixel pass; this is not photographic Gaussian splatting.
// Local Three.js build: vendor/three.module.js (MIT license in vendor/THREE-LICENSE.txt).
import * as THREE from '../vendor/three.module.js';

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// A fiber-rich diffuse map, shared by every leaf. Fine vertical striations and
// broken diagonal cross-veins are visible up close, but do not become stripes.
function leafTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 512;
  const g = canvas.getContext('2d');
  const image = g.createImageData(256, 512);
  const r = random(9841);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const u = Math.abs(x - 128) / 128;
      const fiber = Math.sin(x * .44 + Math.sin(y * .025 + x * .02) * 2.5) * 3.5;
      const center = Math.exp(-Math.pow((x - 128) / 7, 2)) * 30;
      const mottling = (r() - .5) * 26 + Math.sin(y * .09 + x * .05) * 5;
      const shade = center + fiber + mottling - u * 18 + y / 512 * 11;
      const i = (y * 256 + x) * 4;
      image.data[i] = 92 + shade * .72;
      image.data[i + 1] = 130 + shade;
      image.data[i + 2] = 48 + shade * .45;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  const stroke = random(127);
  for (let i = 0; i < 145; i++) {
    const x = stroke() * 256;
    g.strokeStyle = stroke() > .5 ? 'rgba(227,235,144,.23)' : 'rgba(28,66,21,.23)';
    g.lineWidth = .4 + stroke() * 1.3;
    g.beginPath();
    g.moveTo(x, -5);
    g.bezierCurveTo(x + (stroke()-.5)*8, 170, x + (stroke()-.5)*9, 350, x + (stroke()-.5)*7, 520);
    g.stroke();
  }
  for (let i = 0; i < 160; i++) {
    const y = stroke() * 512, side = stroke() < .5 ? -1 : 1;
    g.strokeStyle = 'rgba(227,236,152,.22)';
    g.lineWidth = .45;
    g.beginPath(); g.moveTo(128, y); g.lineTo(128 + side * (28 + stroke() * 77), y + 9 + stroke() * 20); g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function groundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#49613b'; g.fillRect(0, 0, 256, 256);
  const r = random(442);
  for (let i = 0; i < 700; i++) {
    const x = r() * 256, y = r() * 256;
    g.fillStyle = r() > .55 ? 'rgba(181,188,109,.07)' : 'rgba(19,46,22,.08)';
    g.beginPath(); g.ellipse(x, y, 2 + r() * 7, 1 + r() * 4, 0, 0, Math.PI * 2); g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function stemTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96; canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = '#58783c'; g.fillRect(0, 0, 96, 512);
  const r = random(804);
  for (let i = 0; i < 95; i++) {
    const x = r() * 96;
    g.strokeStyle = r() > .5 ? 'rgba(217,230,139,.23)' : 'rgba(29,63,22,.27)';
    g.lineWidth = .4 + r() * 1.8;
    g.beginPath(); g.moveTo(x, 0);
    g.bezierCurveTo(x + (r()-.5)*3, 170, x + (r()-.5)*3, 340, x, 512);
    g.stroke();
  }
  for (let i = 0; i < 34; i++) {
    const y = r() * 512;
    g.fillStyle = 'rgba(24,56,19,.09)';
    g.fillRect(0, y, 96, .5 + r() * 1.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function leafPath(origin, length, lean, depth, t) {
  return new THREE.Vector3(
    origin.x + lean * Math.pow(t, 1.55) + Math.sin(t * Math.PI) * .025,
    origin.y + length * t - .09 * t * t * t,
    origin.z + depth * Math.pow(t, 1.35)
  );
}

function makeLeaf(scene, material, origin, length, width, lean, depth, angle, brightness) {
  const along = 18, across = 8;
  const positions = [], uvs = [], colors = [], indices = [];
  const side = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const point = (t, u) => {
    const p = leafPath(origin, length, lean, depth, t);
    const profile = Math.pow(Math.sin(Math.PI * t), .72) * (1 - .22 * t);
    p.addScaledVector(side, u * width * profile);
    p.y += (1 - u * u) * .035 * Math.sin(Math.PI * t);
    return p;
  };
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    for (let j = 0; j <= across; j++) {
      const u = j / across * 2 - 1;
      const p = point(t, u);
      positions.push(p.x, p.y, p.z);
      uvs.push((u + 1) / 2, t);
      const shade = brightness * (.72 + .28 * t) * (1 - Math.abs(u) * .11);
      colors.push(shade, shade, shade);
      if (i < along && j < across) {
        const a = i * (across + 1) + j;
        indices.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const blade = new THREE.Mesh(geometry, material);
  scene.add(blade);
  // An actual raised midrib catches the light separately from the printed fibers.
  const veinPoints = [];
  for (let i = 1; i < along; i++) {
    const t = i / along;
    const p = point(t, 0);
    p.y += .004;
    veinPoints.push(p);
  }
  const vein = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(veinPoints),
    new THREE.LineBasicMaterial({ color: 0xc3d68b, transparent: true, opacity: .46, depthWrite: false })
  );
  scene.add(vein);
  // Bake tiny colored surface samples once. These are point splats, not live SDFs
  // or photographic Gaussian splats; their 1px footprints survive the pixel pass.
  const r = material.userData.splatRandom;
  const dots = material.userData.splatPositions;
  const pigments = material.userData.splatColors;
  const samples = Math.round(length * width * 1700);
  const pixels = material.userData.leafPixels;
  for (let i = 0; i < samples; i++) {
    const t = .04 + r() * .91, u = (r() * 2 - 1) * .9;
    const p = point(t, u);
    dots.push(p.x, p.y + .008, p.z + .012);
    const ix = Math.min(255, Math.floor((u + 1) * 127.5));
    const iy = Math.min(511, Math.floor((1 - t) * 511));
    const index = (iy * 256 + ix) * 4;
    const light = brightness * (.65 + .3 * t);
    pigments.push(Math.pow(pixels[index] / 255, 2.2) * light,
      Math.pow(pixels[index + 1] / 255, 2.2) * light,
      Math.pow(pixels[index + 2] / 255, 2.2) * light);
  }
}

function stem(scene, origin, height, lean, depth, materials, r) {
  const points = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    points.push(new THREE.Vector3(
      origin.x + lean * t * t,
      origin.y + height * t,
      origin.z + depth * t * t
    ));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, .018 + r() * .009, 7, false), materials.stem);
  scene.add(stalk);
  // Two slim leaves branch out at different heights from the same stalk.
  for (let i = 0; i < 2; i++) {
    const t = .25 + i * .2;
    const start = curve.getPoint(t);
    const sign = i ? -1 : 1;
    makeLeaf(scene, materials.leaf, start, .88 - i * .16, .105,
      sign * (.33 + r() * .1), (r() - .5) * .18, (r() - .5) * .8,
      .85 + r() * .18);
  }
  const tip = curve.getPoint(1);
  flowerHead(scene, tip, materials, r);
}

function flowerHead(scene, tip, materials, r) {
  // Small butter-yellow florets gathered into a loose upright spike, not a dot.
  const stalk = new THREE.Mesh(
    new THREE.CylinderGeometry(.008, .015, .27, 6), materials.stem
  );
  stalk.position.set(tip.x, tip.y + .12, tip.z);
  scene.add(stalk);
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const a = i * 2.4 + r() * .65;
    const radial = (.045 + r() * .055) * (1 - t * .55);
    const bud = new THREE.Mesh(materials.budGeometry, materials.buds[i % materials.buds.length]);
    bud.position.set(tip.x + Math.cos(a) * radial, tip.y + .045 + t * .31,
      tip.z + Math.sin(a) * radial);
    bud.scale.set(.026 + r() * .017, .045 + r() * .035, .026 + r() * .017);
    bud.rotation.z = Math.cos(a) * .42;
    scene.add(bud);
  }
}

function plant(scene, materials, x, z, seed, scale) {
  const r = random(seed);
  // A low fan of overlapping leaves conceals the separate roots.
  for (let i = 0; i < 17; i++) {
    const a = i * 2.399 + r() * .35;
    const origin = new THREE.Vector3(x + (r() - .5) * .16, -.045, z + (r() - .5) * .16);
    const length = (1.05 + r() * 1.05) * scale;
    const lean = Math.cos(a) * (.32 + r() * .66) * scale;
    const depth = Math.sin(a) * (.22 + r() * .48) * scale;
    makeLeaf(scene, materials.leaf, origin, length, .13 + r() * .1,
      lean, depth, a + Math.PI / 2, .78 + r() * .3);
  }
  // Only a few tall flower stems: their individual shapes remain readable.
  for (let i = 0; i < 3; i++) {
    const origin = new THREE.Vector3(x + (i - 1) * .12, 0, z + (r() - .5) * .14);
    stem(scene, origin, (2.5 + r() * .48 + (i === 1 ? .33 : 0)) * scale,
      ((i - 1) * .22 + (r() - .5) * .11) * scale,
      (r() - .5) * .27, materials, r);
  }
}

export function mount(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // Render once into a half-resolution color buffer, then upscale as crisp 2px cells.
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.imageRendering = 'pixelated';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x89966a);
  const camera = new THREE.OrthographicCamera();
  camera.position.set(0, 2.1, 8);
  camera.lookAt(0, 1.7, 0);
  scene.add(new THREE.AmbientLight(0xe4eac9, 1.3));
  const sun = new THREE.DirectionalLight(0xfff7ce, 2.1);
  sun.position.set(-3, 6, 5); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb4ca96, .65);
  fill.position.set(4, 3, -3); scene.add(fill);

  const leafMap = leafTexture(), soilMap = groundTexture(), stalkMap = stemTexture();
  const materials = {
    leaf: new THREE.MeshStandardMaterial({ map: leafMap, bumpMap: leafMap, bumpScale: .04,
      vertexColors: true, side: THREE.DoubleSide, roughness: .97, metalness: 0 }),
    stem: new THREE.MeshStandardMaterial({ map: stalkMap, bumpMap: stalkMap, bumpScale: .018,
      color: 0xb9c79d, roughness: .94 }),
    budGeometry: new THREE.SphereGeometry(1, 8, 6),
    buds: [0xd4ac36, 0xe9c64b, 0xf0d36a, 0xf7df79].map(color =>
      new THREE.MeshStandardMaterial({ color, roughness: .83, side: THREE.DoubleSide }))
  };
  materials.leaf.userData.splatRandom = random(2688);
  materials.leaf.userData.leafPixels = leafMap.image.getContext('2d').getImageData(0, 0, 256, 512).data;
  materials.leaf.userData.splatPositions = [];
  materials.leaf.userData.splatColors = [];
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv; void main(){
      float haze = .025*sin(vUv.x*21.)*sin(vUv.y*16.);
      vec3 lower=vec3(.23,.33,.18), upper=vec3(.64,.71,.51);
      gl_FragColor=vec4(mix(lower,upper,smoothstep(.31,.9,vUv.y))+haze,1.);
    }`
  }));
  backdrop.position.set(0, 2.1, -6); scene.add(backdrop);
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(30, 18),
    new THREE.MeshStandardMaterial({ map: soilMap, color: 0xc3caab, roughness: 1 }));
  earth.rotation.x = -Math.PI / 2;
  earth.position.y = -.08; scene.add(earth);

  plant(scene, materials, -1.85, .14, 9481, 1.05);
  plant(scene, materials, 1.8, -.19, 2173, 1.14);
  const splatGeometry = new THREE.BufferGeometry();
  splatGeometry.setAttribute('position', new THREE.Float32BufferAttribute(materials.leaf.userData.splatPositions, 3));
  splatGeometry.setAttribute('color', new THREE.Float32BufferAttribute(materials.leaf.userData.splatColors, 3));
  const splatMaterial = new THREE.ShaderMaterial({
    vertexShader: `attribute vec3 color; varying vec3 vColor;
      void main(){vColor=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=1.;}`,
    fragmentShader: `varying vec3 vColor;
      void main(){if(length(gl_PointCoord-vec2(.5))>.52) discard;
        gl_FragColor=vec4(vColor,1.);
        #include <colorspace_fragment>
      }`
  });
  scene.add(new THREE.Points(splatGeometry, splatMaterial));

  const pixelBuffer = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true
  });
  const pixelScene = new THREE.Scene();
  const pixelCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pixelMaterial = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: pixelBuffer.texture }, uTexel: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D tScene; uniform vec2 uTexel; varying vec2 vUv;
      float bayer(vec2 p) {
        float x=mod(floor(p.x),4.), y=mod(floor(p.y),4.);
        if(y<1.) return x<1.?0.:x<2.?8.:x<3.?2.:10.;
        if(y<2.) return x<1.?12.:x<2.?4.:x<3.?14.:6.;
        if(y<3.) return x<1.?3.:x<2.?11.:x<3.?1.:9.;
        return x<1.?15.:x<2.?7.:x<3.?13.:5.;
      }
      void main() {
        vec3 col = texture2D(tScene, vUv).rgb;
        vec3 right = texture2D(tScene, vUv + vec2(uTexel.x, 0.)).rgb;
        vec3 above = texture2D(tScene, vUv + vec2(0., uTexel.y)).rgb;
        float detail = smoothstep(.025,.16,length(col-right)+length(col-above));
        float d = (bayer(gl_FragCoord.xy)-7.5)/16.;
        vec3 stepped = floor(col*18. + d*.35 + .5)/18.;
        col = mix(col, stepped, detail);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  pixelScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pixelMaterial));
  function render() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    const pw = Math.ceil(w / 2), ph = Math.ceil(h / 2);
    renderer.setSize(pw, ph, false);
    pixelBuffer.setSize(pw, ph);
    pixelMaterial.uniforms.uTexel.value.set(1 / pw, 1 / ph);
    const halfHeight = 2.35;
    camera.left = -halfHeight * w / h;
    camera.right = halfHeight * w / h;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(pixelBuffer);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(pixelScene, pixelCamera);
  }
  const observer = new ResizeObserver(render);
  observer.observe(container); render();
  return {
    destroy() {
      observer.disconnect();
      scene.traverse(object => {
        if (object.geometry && object.geometry !== materials.budGeometry) object.geometry.dispose();
        if (object.material && ![materials.leaf, materials.stem, ...materials.buds].includes(object.material)) object.material.dispose();
      });
      materials.budGeometry.dispose(); materials.leaf.dispose(); materials.stem.dispose();
      materials.buds.forEach(material => material.dispose());
      leafMap.dispose(); soilMap.dispose(); stalkMap.dispose();
      pixelBuffer.dispose(); pixelMaterial.dispose();
      pixelScene.children[0].geometry.dispose();
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}
