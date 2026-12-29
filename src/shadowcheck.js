// Some graphics chips report support for soft shadow lookups but then shade everything. This draws one lit plate, with nothing
// in front of its light, into a few pixels: if it comes out dark, the game uses the simpler shadow method instead.
import * as THREE from 'three';
export function shadowsWork(gl) {
  const sc = new THREE.Scene(), L = new THREE.DirectionalLight(0xffffff, Math.PI), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10), out = new THREE.WebGLRenderTarget(4, 4), px = new Uint8Array(64);
  L.position.set(0, 0, 5); L.castShadow = true; L.shadow.mapSize.set(16, 16); L.shadow.bias = -0.01; Object.assign(L.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 9 }); sc.add(L);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshLambertMaterial({ color: 0xffffff })); plate.receiveShadow = true; plate.castShadow = true; sc.add(plate); cam.position.z = 4;
  let ok = true; try { gl.setRenderTarget(out); gl.render(sc, cam); gl.readRenderTargetPixels(out, 0, 0, 4, 4, px); ok = px[0] > 128; } catch {} // when the check itself fails, leave things as they are
  gl.setRenderTarget(null); out.dispose(); plate.geometry.dispose(); plate.material.dispose(); L.dispose(); return ok;
}
