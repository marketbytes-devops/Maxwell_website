"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

export default function HeroBanner({
  badge,
  title,
  highlightedText,
  subtitle,
  primaryButtonText,
  secondaryButtonText,
  primaryHref,
  onPrimaryClick,
  onSecondaryClick,
  features,
  bgImage,
  bgImages,
  stamp,
}) {
  const slides =
    Array.isArray(bgImages) && bgImages.length > 0
      ? bgImages
      : [bgImage || "/bannerimage.webp"];

  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [slides.length]);

  const goToPrevSlide = () => {
    setActiveSlide((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  const goToNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % slides.length);
  };

  return (
    <div className="w-full min-h-[600px] md:min-h-[750px] bg-[#0F172A] relative overflow-hidden font-inter flex flex-col justify-center">
      {/* Background Image Carousel */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {slides.map((src, idx) => (
          <img
            key={`${src}-${idx}`}
            src={src}
            alt={`Maxsel commercial kitchen and refrigeration showcase ${idx + 1}`}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
              idx === activeSlide ? "opacity-100 scale-100" : "opacity-0 scale-[1.02]"
            }`}
          />
        ))}
        {/* Gradient Overlay for Text Readability */}
        <div
          className="absolute inset-0 z-[1]"
          style={{
            background: `
              linear-gradient(78.08deg, rgba(15, 23, 42, 0.84) 3.96%, rgba(15, 23, 42, 0.48) 55%, rgba(0, 0, 0, 0.25) 100%),
              linear-gradient(96.45deg, rgba(0, 0, 0, 0.55) 11.54%, rgba(0, 0, 0, 0.18) 74.95%)
            `,
          }}
        />
      </div>

      {/* Carousel Controls (Bottom Right, when multiple slides) */}
      {slides.length > 1 && (
        <div className="absolute bottom-6 right-4 md:right-[40px] xl:right-[80px] z-20 flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-black/35 backdrop-blur-sm px-3 py-2 rounded-full border border-white/15">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Show slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === activeSlide
                    ? "w-6 bg-[#E11D48]"
                    : "w-2 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={goToPrevSlide}
              aria-label="Previous hero image"
              className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-sm flex items-center justify-center transition cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={goToNextSlide}
              aria-label="Next hero image"
              className="w-9 h-9 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-sm flex items-center justify-center transition cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Inner Content Container */}
      <div className="w-full max-w-[1728px] mx-auto px-4 md:px-[40px] xl:px-[80px] pt-[60px] md:pt-[80px] pb-14 md:pb-16 flex flex-col gap-[35px] relative z-10">
        {/* Main Text Container */}
        <motion.div
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          className="relative z-10 flex flex-col gap-[24px] w-full max-w-[800px]"
        >
          {badge && (
            <div className="w-fit border border-gray-400 rounded-full px-4 py-1.5 backdrop-blur-sm bg-black/20">
              <span className="text-white text-sm font-medium">{badge}</span>
            </div>
          )}

          <h1
            className="text-[#FFFFFF] w-full text-[36px] md:text-[56px] leading-[1.2] md:leading-[115%]"
            style={{
              fontFamily: "'42dot Sans', sans-serif",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            {title} {highlightedText && <span className="text-[#E11D48]">{highlightedText}</span>}
          </h1>

          <p
            className="text-[#F1F5F9] w-full"
            style={{
              fontFamily: "'Inter', sans-serif",
              fontWeight: 300,
              fontSize: "18px",
              lineHeight: "160%",
            }}
          >
            {subtitle}
          </p>
        </motion.div>

        {/* Buttons Container */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative z-10 flex flex-wrap md:flex-nowrap items-center gap-[16px] w-full max-w-[415px] h-auto mt-2"
        >
          {primaryButtonText &&
            (primaryHref ? (
              <Link
                href={primaryHref}
                className="flex items-center justify-center bg-[#E11D48] text-white hover:bg-red-700 transition-colors w-full sm:w-[197px] h-[56px] rounded-[8px] py-[16px] px-[32px] gap-[8px] cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500 }}
              >
                {primaryButtonText}
              </Link>
            ) : (
              <button
                type="button"
                onClick={onPrimaryClick}
                className="flex items-center justify-center bg-[#E11D48] text-white hover:bg-red-700 transition-colors w-full sm:w-[197px] h-[56px] rounded-[8px] py-[16px] px-[32px] gap-[8px] cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500 }}
              >
                {primaryButtonText}
              </button>
            ))}

          {secondaryButtonText && (
            <button
              type="button"
              onClick={onSecondaryClick}
              className="flex items-center justify-center bg-transparent border border-white text-white hover:bg-white/10 transition-colors w-full sm:w-[202px] h-[56px] rounded-[8px] py-[16px] px-[32px] gap-[8px] cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif", fontWeight: 500 }}
            >
              {secondaryButtonText}
            </button>
          )}
        </motion.div>

        {/* Bottom Features Bar */}
        {features && features.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between w-full max-w-[825px] h-auto gap-4 mt-6 md:mt-0"
          >
            {features.map((feature, index) => (
              <div key={index} className="flex items-center gap-3 text-white">
                {feature.icon}
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "16px" }}>
                  {feature.text}
                </span>
              </div>
            ))}
          </motion.div>
        )}

        {/* Tilted Stamp (e.g. Built for Professional Performance) */}
        {stamp && (
          <div
            className="absolute z-10 hidden xl:flex items-center justify-center pointer-events-none"
            style={{
              width: stamp.width || "300px",
              height: stamp.height || "159px",
              top: stamp.top,
              left: stamp.left,
              right: stamp.right,
              bottom: stamp.bottom,
              transform: `rotate(${stamp.angle || "-19.01deg"})`,
            }}
          >
            {stamp.content}
          </div>
        )}
      </div>
    </div>
  );
}
