import * as THREE from 'three';

/**
 * Hand-sculpted composite 3D character for Baş Kurtarma Kaptanı ENES ÖZTÜRK.
 * Multi-part THREE.Group (12+ parts):
 * - High-visibility dark orange & anthracite insulated alpine rescue parka
 * - Reflective safety harness bands
 * - Insulated rescue trousers & heavy lugged boots
 * - Helmet with snow goggles
 * - Waterproof gloves
 * - Utility belt with walkie-talkie antenna & active SpotLight headlamp/torch
 */
export class EnesOzturkCharacter {
  public readonly group = new THREE.Group();
  public readonly headlamp: THREE.SpotLight;
  public readonly headlampTarget = new THREE.Object3D();

  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private torso = new THREE.Group();
  private walkPhase = 0;

  constructor() {
    const orangeParkaMat = new THREE.MeshStandardMaterial({
      color: 0xd95d16,
      roughness: 0.65,
      metalness: 0.05,
    });
    const anthraciteMat = new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      roughness: 0.72,
      metalness: 0.08,
    });
    const reflectMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.4,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a382, roughness: 0.75 });
    const goggleMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      roughness: 0.1,
      metalness: 0.3,
      clearcoat: 1.0,
    });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.9 });

    // Torso group pivoted at hips (y = 0.92)
    this.torso.position.set(0, 0.92, 0);

    const jacketBody = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.32), orangeParkaMat);
    jacketBody.position.y = 0.32;
    jacketBody.castShadow = true;
    this.torso.add(jacketBody);

    // Anthracite shoulder yoke
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.34), anthraciteMat);
    yoke.position.y = 0.56;
    this.torso.add(yoke);

    // Reflective safety stripes
    const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.535, 0.06, 0.33), reflectMat);
    chestStripe.position.y = 0.36;
    this.torso.add(chestStripe);

    // Utility belt + Walkie-talkie + Belt flashlight
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.08, 0.33), bootMat);
    belt.position.y = 0.06;
    this.torso.add(belt);

    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.06), bootMat);
    radio.position.set(0.28, 0.14, 0.1);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.18, 6), bootMat);
    antenna.position.set(0.28, 0.28, 0.1);
    this.torso.add(radio, antenna);

    // Head + Rescue Helmet + Snow Goggles
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
    head.position.set(0, 0.78, 0);
    head.castShadow = true;
    this.torso.add(head);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      orangeParkaMat,
    );
    helmet.position.set(0, 0.81, 0);
    helmet.castShadow = true;
    this.torso.add(helmet);

    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.1), goggleMat);
    goggles.position.set(0, 0.81, -0.125);
    this.torso.add(goggles);

    // Headlamp housing & active SpotLight
    const headlampMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10),
      reflectMat,
    );
    headlampMesh.rotation.x = Math.PI / 2;
    headlampMesh.position.set(0, 0.9, -0.16);
    this.torso.add(headlampMesh);

    this.headlamp = new THREE.SpotLight(0xfff7ed, 22, 34, Math.PI / 5, 0.45, 1.5);
    this.headlamp.position.set(0, 0.9, -0.18);
    this.headlampTarget.position.set(0, 0.2, -12);
    this.torso.add(this.headlamp);
    this.torso.add(this.headlampTarget);
    this.headlamp.target = this.headlampTarget;

    // Arms with waterproof gloves
    const buildArm = (side: -1 | 1, target: THREE.Group) => {
      target.position.set(side * 0.34, 0.56, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.16), orangeParkaMat);
      sleeve.position.y = -0.22;
      sleeve.castShadow = true;
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.15), anthraciteMat);
      glove.position.y = -0.5;
      target.add(sleeve, glove);
      this.torso.add(target);
    };
    buildArm(-1, this.leftArm);
    buildArm(1, this.rightArm);

    // Legs with heavy alpine boots (bottom-center grounded at y = 0)
    const buildLeg = (side: -1 | 1, target: THREE.Group) => {
      target.position.set(side * 0.14, 0.92, 0);
      const pant = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), anthraciteMat);
      pant.position.y = -0.36;
      pant.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.3), bootMat);
      boot.position.set(0, -0.82, -0.04);
      boot.castShadow = true;
      target.add(pant, boot);
      this.group.add(target);
    };
    buildLeg(-1, this.leftLeg);
    buildLeg(1, this.rightLeg);

    this.group.add(this.torso);
  }

  public updateAnimation(dt: number, speed: number): void {
    if (speed > 0.25) {
      this.walkPhase += dt * speed * 2.5;
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.75;
      this.rightArm.rotation.x = swing * 0.75;
      this.torso.position.y = 0.92 + Math.abs(Math.cos(this.walkPhase)) * 0.04;
      this.torso.rotation.x = -0.08;
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, 0, 8, dt);
      this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, 0, 8, dt);
      this.leftArm.rotation.x = THREE.MathUtils.damp(this.leftArm.rotation.x, 0, 8, dt);
      this.rightArm.rotation.x = THREE.MathUtils.damp(this.rightArm.rotation.x, 0, 8, dt);
      this.torso.position.y = THREE.MathUtils.damp(this.torso.position.y, 0.92, 8, dt);
      this.torso.rotation.x = THREE.MathUtils.damp(this.torso.rotation.x, 0, 8, dt);
    }
  }
}
