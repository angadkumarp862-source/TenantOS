import React, { useState } from 'react';
import { getInitials } from '../utils/tenant';

function BrandLogo({ logo, companyName = 'TenantOS', size = 40 }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (logo && !imgFailed) {
    return (
      <img
        src={logo}
        alt={`${companyName} logo`}
        className="brand-logo-img"
        style={{ width: size, height: size }}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <div
      className="brand-logo-fallback"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(12, Math.round(size * 0.38)),
      }}
      aria-label={`${companyName} logo`}
    >
      {getInitials(companyName)}
    </div>
  );
}

export default BrandLogo;
