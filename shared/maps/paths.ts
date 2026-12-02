// Path helpers for asset paths (always "/"-separated, relative to the
// client's public/ folder). Plain TypeScript only.

export function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

// Resolves `relative` against directory `base`, collapsing "." and "..".
export function joinPath(base: string, relative: string): string {
  const parts: string[] = [];
  for (const part of `${base}/${relative}`.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) throw new Error(`Path escapes the asset folder: ${base}/${relative}`);
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join("/");
}
