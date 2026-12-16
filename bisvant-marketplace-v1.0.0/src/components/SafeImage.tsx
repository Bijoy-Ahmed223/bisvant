import React, { useState } from 'react';
import { Package } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  aspectClass = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2EEE7] via-[#FAF8F5] to-[#E9E2D4] text-[#7A6B53] ${aspectClass} ${className}`}
        aria-label={alt}
      >
        <Package className="w-7 h-7 stroke-[1.25] mb-2 opacity-60" />
        <span className="font-editorial text-sm tracking-widest uppercase opacity-75">BISVANT</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
