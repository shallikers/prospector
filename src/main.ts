/**
 * A holding page until the look lab arrives.
 *
 * It shows a single low-poly gem turning under a light, to prove the build,
 * the hosting and three.js all work end to end.
 */
import * as THREE from 'three';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('The page has no #game canvas');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.6, 5);

// A cut gem: a low-poly octahedron with flat faces, so each facet catches the light.
const gem = new THREE.Mesh(
  new THREE.OctahedronGeometry(1, 0),
  new THREE.MeshStandardMaterial({ color: 0x3fd0ff, roughness: 0.15, metalness: 0.1, flatShading: true }),
);
gem.scale.set(1, 1.3, 1);
scene.add(gem);

scene.add(new THREE.AmbientLight(0x6a5acd, 0.6));
const key = new THREE.PointLight(0xffffff, 40);
key.position.set(2, 3, 4);
scene.add(key);

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

renderer.setAnimationLoop((time: number) => {
  gem.rotation.y = time / 1500;
  renderer.render(scene, camera);
});

// A testing aid: browser tests wait for this before checking the page.
(window as Window & { prospector?: { ready: boolean } }).prospector = { ready: true };
