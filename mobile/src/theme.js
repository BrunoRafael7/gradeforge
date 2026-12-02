export const C = {
  blue: "#3356f5", blueSoft: "#eef2ff", bg: "#f3f5fb", card: "#fff", border: "#e3e7f0", text: "#22252e", muted: "#6b7280",
  red: "#e5484d", redSoft: "#fdecec", green: "#18a058", greenSoft: "#e7f7ee", orange: "#f08c00", orangeSoft: "#fff4e5",
};
export const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("pt-BR") : "-");
export const pct = (v) => (v == null ? "-" : `${Math.round(v * 100)}%`);
