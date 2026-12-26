// Props for a card or menu row filled with its own colour
// (`background` in content.js). `dark` switches the text to light.
export const tint = (base, { background, dark }) => ({
  className: [base, background && 'tinted', dark && 'on-dark'].filter(Boolean).join(' '),
  style: background && { backgroundColor: background },
});
