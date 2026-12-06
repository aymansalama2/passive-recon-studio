import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { LAYER_COLORS, countLabel } from "../lib/labels";

export default function TechVisual({ nodes, host }) {
  const mountRef = useRef(null);
  const groupRef = useRef(null);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let renderer;
    let animationFrame;
    let resizeObserver;
    try {
      const width = Math.max(mount.clientWidth, 280);
      const height = Math.max(mount.clientHeight, 180);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
      camera.position.set(0, 0, 6.8);
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      if ("outputColorSpace" in renderer && THREE.SRGBColorSpace)
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      mount.replaceChildren(renderer.domElement);
      const group = new THREE.Group();
      groupRef.current = group;
      scene.add(group);
      const reducedMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
        false;
      const renderFrame = () => {
        if (!reducedMotion) group.rotation.y += 0.0025;
        renderer.render(scene, camera);
        animationFrame = window.requestAnimationFrame(renderFrame);
      };
      animationFrame = window.requestAnimationFrame(renderFrame);
      const resize = () => {
        const nextWidth = Math.max(mount.clientWidth, 280);
        const nextHeight = Math.max(mount.clientHeight, 180);
        camera.aspect = nextWidth / nextHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(nextWidth, nextHeight);
      };
      resizeObserver = window.ResizeObserver
        ? new ResizeObserver(resize)
        : null;
      if (resizeObserver) resizeObserver.observe(mount);
      else window.addEventListener("resize", resize);
      return () => {
        window.cancelAnimationFrame(animationFrame);
        resizeObserver?.disconnect();
        if (!resizeObserver) window.removeEventListener("resize", resize);
        renderer.dispose();
        groupRef.current = null;
      };
    } catch {
      setAvailable(false);
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!groupRef.current) return;
    const group = groupRef.current;
    while (group.children.length) {
      const child = group.children.pop();
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
    const root = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 28, 28),
      new THREE.MeshBasicMaterial({
        color: 0xd9793b,
        transparent: true,
        opacity: 0.18,
      }),
    );
    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 20, 20),
      new THREE.MeshBasicMaterial({
        color: 0xb65b3b,
        wireframe: true,
        transparent: true,
        opacity: 0.18,
      }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.012, 8, 80),
      new THREE.MeshBasicMaterial({
        color: 0x84384a,
        transparent: true,
        opacity: 0.55,
      }),
    );
    halo.rotation.x = Math.PI / 2.4;
    group.add(root, wire, halo);
    const colors = {
      teal: 0xd9793b,
      violet: 0x84384a,
      amber: 0xd3a438,
      coral: 0xb65b3b,
    };
    nodes.slice(0, 24).forEach((node, index) => {
      const angle = (index / Math.max(nodes.length, 1)) * Math.PI * 2;
      const radius = 1.35 + (index % 3) * 0.18;
      const point = new THREE.Vector3(
        Math.cos(angle) * radius,
        Math.sin(angle * 1.15) * radius * 0.62,
        Math.sin(angle) * radius * 0.48,
      );
      const color = colors[LAYER_COLORS[node.layer] || "teal"];
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          point,
        ]),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.28,
        }),
      );
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(
          0.065 + Math.min(node.evidence_count || 0, 4) * 0.012,
          12,
          12,
        ),
        new THREE.MeshBasicMaterial({ color }),
      );
      marker.position.copy(point);
      group.add(line, marker);
    });
  }, [nodes]);

  return (
    <div className="stack-visual-shell">
      <div
        className="stack-visual"
        ref={mountRef}
        role="img"
        aria-label="Visualisation 3D de la stack publique"
      >
        {!available && (
          <div className="stack-visual-fallback">
            <span>Visualisation 3D indisponible</span>
            <small>La carte A → Z reste disponible juste en dessous.</small>
          </div>
        )}
      </div>
      <div className="stack-visual-copy">
        <span className="section-kicker">VUE 3D</span>
        <strong>
          {nodes.length
            ? `${countLabel(nodes.length, "technologie")} · ${host}`
            : "En attente d’une cartographie"}
        </strong>
        <span>
          Visualisation locale des signaux déjà collectés · aucune requête
          supplémentaire.
        </span>
      </div>
    </div>
  );
}
