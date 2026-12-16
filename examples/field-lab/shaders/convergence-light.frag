#version 300 es
precision highp float;
uniform sampler2D tex;
out vec4 pixel;
void main() { pixel = texelFetch(tex, ivec2(gl_FragCoord.xy), 0); }
