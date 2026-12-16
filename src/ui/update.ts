/** Writes text only when it changed, so that nothing is read out or redrawn for nothing. */
export const setText = (node: Node, text: string) => {
  if (node.textContent !== text) node.textContent = text;
};

/** Sets or removes an attribute when it differs, and says whether it did. */
export const setAttribute = (node: Element, name: string, value: string | false) => {
  if (node.getAttribute(name) === (value === false ? null : value)) return false;
  if (value === false) node.removeAttribute(name);
  else node.setAttribute(name, value);
  return true;
};
