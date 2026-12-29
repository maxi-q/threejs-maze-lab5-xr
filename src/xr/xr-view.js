import * as THREE from '../../vendor/three.module.js';
import { CELL } from '../maze.js';

export class XRView {
  constructor(maze, renderer, look) {
    Object.assign(this, { maze, renderer, look });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#a9c5de');
    this.scene.fog = new THREE.Fog('#a9c5de', CELL * 5, CELL * 13);
    this.camera = new THREE.PerspectiveCamera(72, 1, .2, CELL * 20);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(new THREE.HemisphereLight('#e7f2ff', '#58685b', 2.2));
    const light = new THREE.DirectionalLight('#ffffff', 2);
    light.position.set(-80, 200, 100);
    this.scene.add(light);
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 38, CELL),
      new THREE.MeshStandardMaterial({ color: '#526b85', roughness: .85 }), maze.walls.length);
    const matrix = new THREE.Matrix4();
    maze.walls.forEach((wall, index) => {
      matrix.makeTranslation(wall.x + CELL / 2, 19, wall.y + CELL / 2);
      walls.setMatrixAt(index, matrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    walls.computeBoundingSphere();
    this.scene.add(walls);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(maze.width, maze.height), new THREE.MeshStandardMaterial({ color: '#edf0e7', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(maze.width / 2, 0, maze.height / 2);
    this.scene.add(floor);
    for (const [zone, color] of [[maze.startZone, '#2376df'], [maze.finishZone, '#23845b']]) {
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), new THREE.MeshBasicMaterial({ color }));
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(zone.x + CELL / 2, .06, zone.y + CELL / 2);
      this.scene.add(tile);
    }
    const finish = new THREE.Mesh(new THREE.TorusGeometry(8, 1, 8, 32), new THREE.MeshBasicMaterial({ color: '#57dc91' }));
    finish.position.set(maze.finishZone.x + CELL / 2, 18, maze.finishZone.y + CELL / 2);
    this.scene.add(finish);
    this.placePlayer(maze.start);
  }
  placePlayer(point) { this.camera.position.set(point.x, 16, point.y); this.dirty = true; }
  resize(width, height) { this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.dirty = true; }
  updateLook() {
    this.camera.rotation.set(this.look.pitch, -this.look.heading, 0, 'YXZ');
    this.dirty = true;
  }
  draw() {
    if (!this.dirty) return;
    this.updateLook();
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }
}
