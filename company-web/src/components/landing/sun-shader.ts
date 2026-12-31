/** A full-screen pass that paints the sun: boiling surface inside the disc, flames and glow outside it. */
export const sunVertex = `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const sunFragment = `
  precision highp float;

  uniform vec2 uCentre;   // in drawing-buffer pixels, from the bottom left
  uniform float uRadius;  // in drawing-buffer pixels
  uniform float uTime;
  uniform vec2 uTilt;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + 11.7;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 p = (gl_FragCoord.xy - uCentre) / uRadius;
    float d = length(p);
    float pixel = 1.5 / uRadius;

    // Flames: noise read around the rim, flowing outwards.
    vec2 around = p / max(d, 0.001);
    float reach = max(d - 1.0, 0.0);
    float flame = fbm(vec3(around * 9.0, reach * 7.0 - uTime * 0.22));
    float tongue = pow(smoothstep(0.28, 0.8, flame), 2.0);
    float glow = exp(-reach * (22.0 - tongue * 16.0)) * (0.45 + tongue * 1.1) + exp(-reach * 3.2) * 0.3;
    vec3 glowColour = mix(vec3(0.91, 0.25, 0.02), vec3(1.0, 0.72, 0.22), exp(-reach * 18.0));
    float glowAlpha = clamp(glow, 0.0, 1.0);

    vec3 surface = vec3(0.0);
    float disc = 1.0 - smoothstep(1.0 - pixel, 1.0 + pixel, d);
    if (disc > 0.0) {
      vec3 n = vec3(p, sqrt(max(1.0 - d * d, 0.0)));
      // Turn the ball slowly, leaning a little towards the pointer.
      float a = uTime * 0.025 + uTilt.x;
      float b = 0.35 + uTilt.y;
      n.yz = mat2(cos(b), -sin(b), sin(b), cos(b)) * n.yz;
      n.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * n.xz;

      vec3 flow = vec3(fbm(n * 4.0 + uTime * 0.06), fbm(n * 4.0 - uTime * 0.05), fbm(n * 4.0 + 5.2));
      float cells = fbm(n * 9.0 + flow * 2.4);
      float grain = noise(n * 60.0 + flow * 6.0 + uTime * 0.4);
      float heat = smoothstep(0.22, 0.78, cells) * 0.85 + grain * 0.22;

      surface = mix(vec3(0.55, 0.08, 0.0), vec3(0.98, 0.33, 0.02), smoothstep(0.0, 0.45, heat));
      surface = mix(surface, vec3(1.0, 0.68, 0.16), smoothstep(0.42, 0.75, heat));
      surface = mix(surface, vec3(1.0, 0.94, 0.66), smoothstep(0.72, 1.05, heat));
      // Bright rim, as at the edge of the real sun seen close up.
      surface = mix(surface, vec3(1.0, 0.78, 0.3), pow(smoothstep(0.86, 1.0, d), 2.0) * 0.85);
      // Deeper colour towards the bottom keeps the lower edge of the page calm.
      surface *= mix(0.55, 1.0, smoothstep(0.25, 0.95, p.y));
    }

    // Written with premultiplied alpha, so the page's night colour shows through the glow.
    vec3 colour = mix(glowColour * glowAlpha, surface, disc);
    gl_FragColor = vec4(colour, mix(glowAlpha, 1.0, disc));
  }
`;
