import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

function init() {
  const container = document.getElementById("lamp3d-canvas");
  const btn = document.getElementById("toggleLampBtn");
  if (!container) return;

  let width = Math.max(container.clientWidth || container.offsetWidth, 320);
  let height = Math.max(container.clientHeight || container.offsetHeight, 320);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1210);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 100);
  camera.position.set(1.35, 0.72, 1.45);
  camera.lookAt(0.22, 0.28, 0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.22, 0.32, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 1.55;
  controls.maxDistance = 3.2;
  controls.maxPolarAngle = Math.PI * 0.55;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;

  const brushedBody = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2c2c30),
    metalness: 0.88,
    roughness: 0.32,
    envMapIntensity: 1,
  });

  const shadeOuterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x35353a),
    metalness: 0.9,
    roughness: 0.38,
    clearcoat: 0.18,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1,
    side: THREE.DoubleSide,
  });

  const shadeInnerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xeae6de),
    metalness: 0,
    roughness: 0.92,
    side: THREE.BackSide,
  });

  const bulbOnMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xfffff2),
    emissive: new THREE.Color(0xffcc88),
    emissiveIntensity: 2.8,
    roughness: 0.22,
    metalness: 0,
    transmission: 0.12,
    thickness: 0.15,
    ior: 1.48,
  });

  const bulbOffMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x7a7974),
    roughness: 0.55,
    metalness: 0.12,
    emissive: new THREE.Color(0x0a0a0a),
    emissiveIntensity: 0.08,
  });

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0).texture;
  pmrem.dispose();

  scene.add(new THREE.AmbientLight(0xc8d4e8, 0.14));
  const hemi = new THREE.HemisphereLight(0xa8b8c8, 0x1a1e22, 0.42);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0xe8f0ff, 0.35);
  rim.position.set(-2.2, 3.5, 1.8);
  scene.add(rim);

  const deskMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x1e2422),
    roughness: 0.78,
    metalness: 0.06,
  });
  const desk = new THREE.Mesh(new THREE.CircleGeometry(2.8, 72), deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = 0;
  desk.receiveShadow = true;
  scene.add(desk);

  const lampRoot = new THREE.Group();
  scene.add(lampRoot);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.31, 0.34, 0.048, 64),
    brushedBody
  );
  base.position.y = 0.024;
  base.castShadow = true;
  base.receiveShadow = true;
  lampRoot.add(base);

  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.012, 12, 48),
    brushedBody
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.048;
  baseRing.castShadow = true;
  lampRoot.add(baseRing);

  const poleH = 0.56;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.03, poleH, 28),
    brushedBody
  );
  pole.position.y = 0.048 + poleH / 2;
  pole.castShadow = true;
  lampRoot.add(pole);

  const poleTopY = 0.048 + poleH;

  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.038, 24, 20), brushedBody);
  joint.position.set(0, poleTopY, 0);
  joint.castShadow = true;
  lampRoot.add(joint);

  const armLen = 0.44;
  const arm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, armLen, 18),
    brushedBody
  );
  arm.rotation.z = Math.PI / 2;
  arm.position.set(armLen / 2, poleTopY, 0);
  arm.castShadow = true;
  lampRoot.add(arm);

  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 16), brushedBody);
  elbow.position.set(armLen, poleTopY, 0);
  elbow.castShadow = true;
  lampRoot.add(elbow);

  const head = new THREE.Group();
  head.position.set(armLen, poleTopY, 0);
  head.rotation.z = -0.48;
  lampRoot.add(head);

  const shadeH = 0.27;
  const shadeOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.3, shadeH, 56, 1, true),
    shadeOuterMat
  );
  shadeOuter.position.y = -shadeH * 0.5 + 0.015;
  shadeOuter.castShadow = true;
  head.add(shadeOuter);

  const shadeInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.285, shadeH - 0.012, 56, 1, true),
    shadeInnerMat
  );
  shadeInner.position.copy(shadeOuter.position);
  head.add(shadeInner);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 16), brushedBody);
  finial.position.y = 0.09;
  head.add(finial);

  const bulbGeom = new THREE.SphereGeometry(0.048, 28, 22);
  const bulb = new THREE.Mesh(bulbGeom, bulbOnMat);
  bulb.position.set(0, 0.055, 0);
  head.add(bulb);

  const spot = new THREE.SpotLight(0xfff1e0, 0, 9, Math.PI / 5.2, 0.38, 1.5);
  spot.position.set(0, 0.04, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.1;
  spot.shadow.camera.far = 12;
  spot.shadow.bias = -0.00025;
  spot.shadow.normalBias = 0.02;
  head.add(spot);

  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -2.2, 0);
  head.add(spotTarget);
  spot.target = spotTarget;

  const SPOT_ON = 52;
  const SPOT_OFF = 0;
  spot.intensity = SPOT_ON;

  let lampOn = true;
  if (btn) {
    btn.addEventListener("click", function () {
      lampOn = !lampOn;
      btn.textContent = lampOn ? "Turn lamp off" : "Turn lamp on";
      if (lampOn) {
        spot.intensity = SPOT_ON;
        bulb.material = bulbOnMat;
        shadeInnerMat.color.setHex(0xeae6de);
        shadeInnerMat.emissive.setHex(0x000000);
        shadeInnerMat.emissiveIntensity = 0;
      } else {
        spot.intensity = SPOT_OFF;
        bulb.material = bulbOffMat;
        shadeInnerMat.color.setHex(0x4a4845);
      }
    });
  }

  function onResize() {
    if (!container.isConnected) return;
    width = Math.max(container.clientWidth, 280);
    height = Math.max(container.clientHeight, 280);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }
  window.addEventListener("resize", onResize);

  let t0 = performance.now();
  function animate(now) {
    controls.update();
    if (lampOn) {
      const t = (now - t0) * 0.001;
      const flicker = 1 + Math.sin(t * 2.1) * 0.012 + Math.sin(t * 11.7) * 0.004;
      spot.intensity = SPOT_ON * flicker;
      bulbOnMat.emissiveIntensity = 2.5 + Math.sin(t * 1.8) * 0.08;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}

init();
