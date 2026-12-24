"use client";

import React, { useEffect, useState } from "react";

const STATS = [
  { target: 5000, label: "Happy Clients Served" },
  { target: 1200, label: "Products Cataloged" },
  { target: 15, label: "Premium Brands Represented" },
  { target: 10, label: "Years of Culinary Design" },
];

const ASC_MS = 2200;
const HOLD_TOP_MS = 1400;
const DESC_MS = 1800;
const HOLD_BOTTOM_MS = 350;
const CYCLE_MS = ASC_MS + HOLD_TOP_MS + DESC_MS + HOLD_BOTTOM_MS;

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export default function Achievements() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frameId;
    let startTime = null;

    const tick = (timestamp) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = (timestamp - startTime) % CYCLE_MS;

      let nextProgress = 0;
      if (elapsed < ASC_MS) {
        nextProgress = easeInOutQuad(elapsed / ASC_MS);
      } else if (elapsed < ASC_MS + HOLD_TOP_MS) {
        nextProgress = 1;
      } else if (elapsed < ASC_MS + HOLD_TOP_MS + DESC_MS) {
        const descT = (elapsed - ASC_MS - HOLD_TOP_MS) / DESC_MS;
        nextProgress = 1 - easeInOutQuad(descT);
      } else {
        nextProgress = 0;
      }

      setProgress(nextProgress);
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <section className="w-full bg-[#0F172A] font-poppins">
      <div className="container mx-auto px-4 xl:px-[80px] py-[64px] max-w-[1728px]">
        <div className="flex flex-wrap lg:flex-nowrap justify-between items-center gap-10">
          {STATS.map((stat, index) => {
            const currentVal = Math.max(1, Math.round(1 + (stat.target - 1) * progress));
            return (
              <div
                key={index}
                className="flex flex-col items-center justify-center text-center gap-4 w-full sm:w-auto"
              >
                <h3 className="text-[#E11D48] text-[50px] font-semibold leading-none tabular-nums">
                  {currentVal.toLocaleString("en-US")}+
                </h3>
                <p className="text-[#F1F5F9] text-[16px] font-medium leading-none">
                  {stat.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
