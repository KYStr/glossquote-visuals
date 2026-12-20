// The browser quotes from the same assortment the server uses to settle a box.
export const flavors = ['mandarin', 'lime', 'guava'];
export const boxes = {
  6:  { subtotal: 390, shipping: 80 },
  12: { subtotal: 720, shipping: 0 }
};
export function quote(size) {
  const { subtotal, shipping } = boxes[size];
  return { subtotal, shipping, total: subtotal + shipping };
}
export const nicknamePattern = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._·-]{0,19}$/u;
