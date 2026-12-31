"use client";

import { animate } from "animejs";
import { useEffect, useRef } from "react";

import { sunFragment, sunVertex } from "./sun-shader";

/**
 * The hero's sun, rising from the bottom edge.
 * Fills its parent; `horizon` is the empty block that marks where the sun's top should sit.
 */
export function SolarSun({ horizon }: { horizon: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = container.current!;
    const marker = document.getElementById(horizon)!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    let cleanup = () => {};

    // three.js is loaded after the page, so the heading and buttons never wait for it.
    import("three").then((THREE) => {
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true });
      } catch {
        return; // No WebGL: the section's own glow stands in.
      }
      const ratio = Math.min(window.devicePixelRatio, 1.25);
      renderer.setPixelRatio(ratio);
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      host.prepend(canvas);

      const uniforms = {
        uCentre: { value: new THREE.Vector2() },
        uRadius: { value: 1 },
        uTime: { value: 0 },
        uTilt: { value: new THREE.Vector2() },
      };
      const geometry = new THREE.PlaneGeometry(2, 2);
      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: sunVertex,
        fragmentShader: sunFragment,
        blending: THREE.NoBlending,
      });
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(geometry, material));
      const camera = new THREE.Camera();

      const progress = { rise: reduced ? 1 : 0 };
      const rising = reduced ? null : animate(progress, { rise: 1, duration: 2600, ease: "outExpo" });

      const sun = { x: 0, top: 0, radius: 0, height: 0 };
      const tilt = { x: 0, y: 0 };
      let time = 0;
      let visible = true;
      let frame = 0;
      let previous = performance.now();

      const draw = (now: number) => {
        // A frame can be stamped just before the loop was woken, so never step backwards.
        const dt = Math.max(0, Math.min(0.05, (now - previous) / 1000));
        previous = now;
        if (!reduced) time += dt;

        const top = sun.top + (1 - progress.rise) * 220;
        const centreY = top + sun.radius;
        uniforms.uCentre.value.set(sun.x * ratio, (sun.height - centreY) * ratio);
        uniforms.uRadius.value = sun.radius * ratio;
        uniforms.uTime.value = time + 20;
        uniforms.uTilt.value.x += (tilt.x - uniforms.uTilt.value.x) * 0.04;
        uniforms.uTilt.value.y += (tilt.y - uniforms.uTilt.value.y) * 0.04;
        renderer.render(scene, camera);

        // With reduced motion one still frame is enough.
        if (visible && !reduced) frame = requestAnimationFrame(draw);
      };
      const wake = () => {
        cancelAnimationFrame(frame);
        previous = performance.now();
        frame = requestAnimationFrame(draw);
      };

      const measure = () => {
        const box = host.getBoundingClientRect();
        if (!box.width) return;
        sun.height = box.height;
        sun.x = box.width / 2;
        sun.top = marker.getBoundingClientRect().top - box.top + (box.width < 768 ? 36 : 70);
        sun.radius = Math.min(560, Math.max(300, box.width * 0.44));
        renderer.setSize(box.width, box.height, false);
        wake();
      };
      const resizer = new ResizeObserver(measure);
      resizer.observe(host);
      const watcher = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) wake();
      });
      watcher.observe(host);

      const move = (event: PointerEvent) => {
        if (reduced) return;
        tilt.x = (event.clientX / window.innerWidth - 0.5) * 0.5;
        tilt.y = (event.clientY / window.innerHeight - 0.5) * 0.3;
      };
      window.addEventListener("pointermove", move);

      cleanup = () => {
        cancelAnimationFrame(frame);
        rising?.pause();
        window.removeEventListener("pointermove", move);
        resizer.disconnect();
        watcher.disconnect();
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        canvas.remove();
      };
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [horizon]);

  return <div ref={container} className="pointer-events-none absolute inset-0 overflow-hidden" />;
}
