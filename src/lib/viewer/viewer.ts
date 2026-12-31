import {
	BufferAttribute,
	BufferGeometry,
	DirectionalLight,
	DoubleSide,
	HemisphereLight,
	Mesh as SceneMesh,
	MeshStandardMaterial,
	PerspectiveCamera,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { sizeOf, type Mesh } from './mesh.ts';

const PREVIEW_SIZE = 384;
/** From the front right and above */
const DIRECTION = new Vector3(0.55, -1, 0.6).normalize();

/** Shows one mesh. The background stays transparent, so it follows light and dark mode. */
export class Viewer {
	private readonly renderer: WebGLRenderer;
	private readonly scene = new Scene();
	private readonly material = new MeshStandardMaterial({
		// Clearly visible on light and dark backgrounds
		color: 0x3a9ca6,
		roughness: 0.65,
		// Files do not always say correctly which side of a triangle is outside
		side: DoubleSide
	});
	private readonly object = new SceneMesh(new BufferGeometry(), this.material);
	private readonly camera = new PerspectiveCamera(30);
	private readonly controls: OrbitControls;
	private corners: Vector3[] = [];
	private frame = 0;

	/** Throws when the browser has no WebGL */
	constructor(private readonly canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
		this.renderer.setClearAlpha(0);
		this.camera.up.set(0, 0, 1);
		const light = new DirectionalLight(0xffffff, 2.2);
		light.position.set(-0.6, 0.8, 1);
		// The light moves with the camera, so that no side is ever dark
		this.camera.add(light, light.target);
		const ambient = new HemisphereLight(0xffffff, 0x8090a0, 1.6);
		ambient.position.set(0, 0, 1);
		this.scene.add(this.object, this.camera, ambient);
		this.controls = new OrbitControls(this.camera, canvas);
		this.controls.addEventListener('change', this.requestRender);
	}

	show(mesh: Mesh): void {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
		if (mesh.normals) geometry.setAttribute('normal', new BufferAttribute(mesh.normals, 3));
		if (mesh.indices) geometry.setIndex(new BufferAttribute(mesh.indices, 1));
		if (this.material.flatShading !== !mesh.normals) {
			this.material.flatShading = !mesh.normals;
			this.material.needsUpdate = true;
		}
		// Moved to the origin, as 32 bit floats become imprecise far away from it
		const [x, y, z] = sizeOf(mesh).map((size) => size / 2);
		geometry.translate(-mesh.min[0] - x, -mesh.min[1] - y, -mesh.min[2] - z);
		this.object.geometry.dispose();
		this.object.geometry = geometry;
		this.object.frustumCulled = false;
		this.corners = [-1, 1].flatMap((i) =>
			[-1, 1].flatMap((j) => [-1, 1].map((k) => new Vector3(x * i, y * j, z * k)))
		);
		this.reset();
	}

	/** Back to the first view, with the whole model filling the picture */
	reset(): void {
		this.controls.target.set(0, 0, 0);
		this.aim();
		this.controls.update();
		this.requestRender();
	}

	resize(width: number, height: number): void {
		if (!width || !height) return;
		this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
		this.renderer.setSize(width, height, false);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		// At once, because changing the size has cleared the canvas
		this.render();
	}

	/** Arrow keys turn the model, plus and minus zoom. Returns whether the key was used. */
	handleKey(key: string): boolean {
		const step = Math.PI / 24;
		const actions: Record<string, () => void> = {
			ArrowLeft: () => this.controls.rotateLeft(step),
			ArrowRight: () => this.controls.rotateLeft(-step),
			ArrowUp: () => this.controls.rotateUp(step),
			ArrowDown: () => this.controls.rotateUp(-step),
			'+': () => this.controls.dollyIn(1.1),
			'-': () => this.controls.dollyOut(1.1)
		};
		if (!Object.hasOwn(actions, key)) return false;
		actions[key]();
		this.controls.update();
		return true;
	}

	/** Renders the first view as a square PNG with a transparent background. */
	async preview(): Promise<Blob> {
		const { width, height } = this.canvas;
		this.renderer.setPixelRatio(1);
		this.renderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE, false);
		this.camera.aspect = 1;
		this.camera.updateProjectionMatrix();
		this.reset();
		this.render();
		// Takes the picture now, even though it is only encoded later
		const blob = new Promise<Blob>((resolve, reject) =>
			this.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))))
		);
		const ratio = Math.min(devicePixelRatio, 2);
		this.resize(width / ratio, height / ratio);
		this.reset();
		this.render();
		return blob;
	}

	dispose(): void {
		cancelAnimationFrame(this.frame);
		this.controls.dispose();
		this.object.geometry.dispose();
		this.material.dispose();
		this.renderer.dispose();
		// Browsers allow only a few contexts at the same time
		this.renderer.forceContextLoss();
	}

	/** Moves the camera just far enough away to see all corners of the bounding box */
	private aim(): void {
		const { camera } = this;
		camera.position.copy(DIRECTION);
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
		const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
		const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
		const vertical = Math.tan((camera.fov * Math.PI) / 360);
		const horizontal = vertical * camera.aspect;
		let distance = 0;
		let radius = 0;
		for (const corner of this.corners) {
			radius = corner.length();
			distance = Math.max(
				distance,
				corner.dot(DIRECTION) + Math.abs(corner.dot(right)) / horizontal,
				corner.dot(DIRECTION) + Math.abs(corner.dot(up)) / vertical
			);
		}
		distance = distance * 1.08 || 1;
		camera.position.copy(DIRECTION).multiplyScalar(distance);
		camera.near = distance / 100;
		camera.far = distance * 10 + radius * 2;
		camera.updateProjectionMatrix();
		this.controls.minDistance = distance / 20;
		this.controls.maxDistance = distance * 8;
	}

	private requestRender = () => {
		this.frame ||= requestAnimationFrame(this.render);
	};

	private render = () => {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
		this.renderer.render(this.scene, this.camera);
	};
}
