import * as THREE from '../vendor/three.module.js';
import { CELL } from './maze.js';

export class GameView {
  constructor(element, maze) {
    this.element = element;
    this.maze = maze;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#ffffff');
    this.camera = new THREE.OrthographicCamera(0, maze.width, 0, -maze.height, .1, 100);
    this.camera.position.z = 10;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.setAttribute('aria-label', 'Лабиринт. Синий старт слева сверху, зелёный финиш справа снизу.');
    this.renderer.domElement.setAttribute('role', 'img');
    element.append(this.renderer.domElement);
    const walls = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(CELL, CELL),
      new THREE.MeshBasicMaterial({ color: '#26354a' }), maze.walls.length);
    const matrix = new THREE.Matrix4();
    maze.walls.forEach((wall, index) => {
      matrix.makeTranslation(wall.x + CELL / 2, -wall.y - CELL / 2, 0);
      walls.setMatrixAt(index, matrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    walls.computeBoundingSphere();
    this.scene.add(walls);
    this.addZone(maze.startZone, '#2376df');
    this.addZone(maze.finishZone, '#23845b');
    this.player = new THREE.Group();
    this.player.add(new THREE.Mesh(new THREE.CircleGeometry(maze.radius, 48), new THREE.MeshBasicMaterial({ color: '#ffd467' })));
    const border = new THREE.Mesh(new THREE.RingGeometry(maze.radius - .35, maze.radius + .65, 48), new THREE.MeshBasicMaterial({ color: '#1d2d44' }));
    border.position.z = .02;
    this.player.add(border);
    this.scene.add(this.player);
    this.dirty = true;
    this.placePlayer(maze.start);
  }
  addZone(zone, color) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(zone.width, zone.height), new THREE.MeshBasicMaterial({ color }));
    mesh.position.set(zone.x + zone.width / 2, -zone.y - zone.height / 2, .1);
    this.scene.add(mesh);
  }
  placePlayer(point) {
    this.player.position.set(point.x, -point.y, .5);
    this.position = { ...point };
    this.frameCamera();
    this.dirty = true;
  }
  resize(width, height, compact = false) {
    this.screenWidth = width;
    this.screenHeight = height;
    this.compact = compact;
    this.renderer.setSize(width, height, false);
    this.frameCamera();
    this.dirty = true;
  }
  setOverview(enabled) { this.overview = enabled; this.frameCamera(); this.dirty = true; }
  frameCamera() {
    if (!this.screenWidth || !this.position) return;
    const aspect = this.screenWidth / this.screenHeight;
    this.worldWidth = this.compact && !this.overview ? CELL * 15 : Math.max(this.maze.width, this.maze.height * aspect);
    this.worldHeight = this.worldWidth / aspect;
    const origin = (center, world, field) => world >= field ? (field - world) / 2 : Math.max(0, Math.min(field - world, center - world / 2));
    this.camera.left = 0;
    this.camera.right = this.worldWidth;
    this.camera.top = 0;
    this.camera.bottom = -this.worldHeight;
    this.camera.position.x = origin(this.position.x, this.worldWidth, this.maze.width);
    this.camera.position.y = -origin(this.position.y, this.worldHeight, this.maze.height);
    this.camera.updateProjectionMatrix();
  }
  toWorld(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: this.camera.position.x + (clientX - rect.left) / rect.width * this.worldWidth,
      y: -this.camera.position.y + (clientY - rect.top) / rect.height * this.worldHeight };
  }
  toScreen(point) {
    return { x: (point.x - this.camera.position.x) / this.worldWidth * this.screenWidth,
      y: (point.y + this.camera.position.y) / this.worldHeight * this.screenHeight };
  }
  draw() {
    if (!this.dirty) return;
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }
}
