const paths = {
  archive: '<path d="M4 8h16v12H4zM3 4h18v4H3zM9 12h6"/>',
  waves:
    '<path d="M2 9c4 1 5-5 9-3s5 5 11 0M2 14c4 1 5-5 9-3s5 5 11 0M2 19c4 1 5-5 9-3s5 5 11 0"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v6l4 2"/>',
  bell: '<path d="M4 17h16c-3-3-2-6-3-10a5.5 5.5 0 0 0-10 0c-1 4 0 7-3 10Zm6 3a3 3 0 0 0 4 0"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  drop: '<path d="M12 2c1 4 7 9 7 13a7 7 0 1 1-14 0c0-4 6-9 7-13Z"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20l-5 1 1-5Zm9-9 4 4"/>',
  jug: '<path d="M8 3h8v4l3 3v10H5V10l3-3V3Zm0 4h8M8 2h8m0 8 1 2v4h-3v-5"/>',
  glass: '<path d="M4 5h16l-2 15H6L4 5Zm1 7c4-3 8 2 14-1"/>',
  tall: '<path d="M6 3h12l-1 18H7L6 3Zm0 8c4-2 7 2 12-1"/>',
  sliders:
    '<path d="M3 7h7m4 0h7M3 17h11m4 0h3"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  bolt: '<path d="m14 2-11 12h8l-1 8L21 9h-8l1-7Z"/>',
  moon: '<path d="M19 15A9 9 0 0 1 9 4a9 9 0 1 0 12 10Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
};
export const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[n] || "") +
  "</svg>";
export function icons() {
  document.querySelectorAll("[data-i]").forEach((el) => {
    el.innerHTML = icon(el.dataset.i);
    el.removeAttribute("data-i");
  });
}
