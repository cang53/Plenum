import people from "@/data/demoPeople.json";

// shortcut: only the fictional demo people have pictures (illustrated SVGs in public/avatars, made by `npm run seed:showcase`);
// add a profiles avatar column when real people can upload their own.
const HAS = new Set(people.map((p) => p.email));

// Style for an initials circle: the picture covers it and the initials stay in the markup for when there is none.
export const faceStyle = (email?: string | null) =>
  email && HAS.has(email) ? { backgroundImage: `url(/avatars/${email.split("@")[0]}.svg)`, backgroundSize: "cover", color: "transparent" } : undefined;
