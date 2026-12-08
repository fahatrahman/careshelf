/**
 * Free product photos from Unsplash (unsplash.com/license: free to use, no permission needed).
 * Served straight from Unsplash's image CDN, resized on the fly.
 */
export const PHOTOS = {
  laptop: { id: "1496181133206-80ce9b88a853", alt: "Laptop on a wooden desk" },
  macbook: { id: "1541807084-5c52b6b3adef", alt: "Open laptop" },
  laptopGlow: { id: "1525547719571-a2d4ac8945e2", alt: "Laptop keyboard in purple light" },
  phone: { id: "1511707171634-5f897ff02aa9", alt: "Smartphone" },
  phoneBlank: { id: "1634403665481-74948d815f03", alt: "Smartphone on a pastel background" },
  cameraKit: { id: "1516035069371-29a1b244cc32", alt: "Camera and lenses" },
  cameraRetro: { id: "1510127034890-ba27508e9f1c", alt: "Vintage film camera" },
  cameraDslr: { id: "1502920917128-1aa500764cbd", alt: "DSLR camera" },
  cameraMirrorless: { id: "1616088886430-ccd86fef0713", alt: "Mirrorless camera" },
  headphonesYellow: { id: "1505740420928-5e560c06d30e", alt: "Headphones on a yellow background" },
  headphonesDark: { id: "1618366712010-f4ae9c647dcb", alt: "Dark over-ear headphones" },
  headphonesGrey: { id: "1546435770-a3e426bf472b", alt: "Grey headphones" },
  headphonesRose: { id: "1545127398-14699f92334b", alt: "Rose gold headphones" },
  watch: { id: "1579586337278-3befd40fd17a", alt: "Smartwatch" },
  watchDark: { id: "1546868871-7041f2a55e12", alt: "Black smartwatch" },
  controller: { id: "1612287230202-1ff1d85d1bdf", alt: "Game controller in neon light" },
  sneakerRed: { id: "1542291026-7eec264c27ff", alt: "Red running shoe" },
  sneakerLime: { id: "1606107557195-0e29a4b5b4aa", alt: "Lime green trainer" },
  sneakerPastel: { id: "1595950653106-6c9ebd614d3a", alt: "Pastel sneakers" },
  keyboard: { id: "1511467687858-23d96c32e4ae", alt: "Wireless keyboard" },
  keyboardWhite: { id: "1587829741301-dc798b83add3", alt: "White keyboard" },
  speaker: { id: "1545454675-3531b543be5d", alt: "Bookshelf speaker" },
  tablet: { id: "1544244015-0df4b3ffc6b0", alt: "Tablet" },
  books: { id: "1495446815901-a7297e633e8d", alt: "Row of books" },
} as const;

export type PhotoKey = keyof typeof PHOTOS;

export const photoUrl = (key: PhotoKey, width = 600, height?: number) =>
  `https://images.unsplash.com/photo-${PHOTOS[key].id}?auto=format&fit=crop&q=70&w=${width}${height ? `&h=${height}` : ""}`;
