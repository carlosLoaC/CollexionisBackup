// Next.js 15 app router doesn't use _document, but Next.js build expects it during static generation.
// This file is here to satisfy the build system. All layout/metadata is in layout.tsx.
export default function Document() {
  return null;
}
