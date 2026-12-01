/*
 * Product screenshot shown at its natural aspect ratio: never cropped (no object-cover) and never stretched
 * (height is auto, width/height attributes reserve the correct space to avoid layout shift).
 */
export default function LandingScreenshot({ src, alt, width, height, caption, className = '' }) {
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-lg border border-helio-border bg-helio-card shadow-lg shadow-black/30">
        <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async"
          className="block h-auto w-full" />
      </div>
      {caption && <figcaption className="mt-3 text-xs leading-relaxed text-helio-muted">{caption}</figcaption>}
    </figure>
  );
}
