import { useState } from 'react';

/*
 * A real photograph with its credit. If the file is missing or fails to load, the whole figure is removed so the
 * section keeps working as text; nothing is drawn in its place.
 */
export default function LandingPhoto({ src, alt, credit, className = '', imgClassName = '' }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className={className}>
      <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)}
        className={`block w-full border border-helio-border object-cover ${imgClassName}`} />
      {credit && <figcaption className="mt-2 text-xs leading-relaxed text-helio-muted">{credit}</figcaption>}
    </figure>
  );
}
