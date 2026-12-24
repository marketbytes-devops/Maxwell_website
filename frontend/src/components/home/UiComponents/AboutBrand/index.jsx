"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import showroomImg from "@/assets/About_us/story_modern.jpg";

const SHOWCASE_SLIDES = [
  {
    src: showroomImg,
    alt: "Maxsel Agencies showroom in Kerala featuring Western and Hoshizaki equipment",
  },
  {
    src: "/projects/card1.webp",
    alt: "Commercial hotel kitchen suite installation in Kerala",
  },
  {
    src: "/solutions/card2.webp",
    alt: "Stainless steel commercial cooking line and preparation kitchen",
  },
  {
    src: "/projects/card3.webp",
    alt: "Industrial bakery ovens and preparation tables",
  },
];

export default function AboutBrand() {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="w-full py-20 bg-white font-poppins">
      <div className="container mx-auto px-4 xl:px-[80px] max-w-[1728px]">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-[40px] xl:gap-[80px]">
          {/* Left Side: Image Showcase (Video removed) */}
          <div className="w-full lg:w-[612px] h-[320px] sm:h-[420px] md:h-[583px] rounded-[16px] overflow-hidden border border-gray-200 shadow-xl bg-slate-100 relative shrink-0">
            {SHOWCASE_SLIDES.map((slide, idx) => (
              <Image
                key={idx}
                src={slide.src}
                alt={slide.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 612px"
                priority={idx === 0}
                className={`object-cover object-center transition-opacity duration-1000 ease-in-out ${
                  idx === activeSlide ? "opacity-100" : "opacity-0"
                }`}
              />
            ))}

            {/* Subtle Slide Indicator Dots */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-black/40 backdrop-blur-sm px-3 py-1.5 rounded-full">
              {SHOWCASE_SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`View showcase image ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeSlide
                      ? "w-5 bg-[#FBBF24]"
                      : "w-2 bg-white/60 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Right Side: Text Content */}
          <div className="flex flex-col flex-grow max-w-[840px] text-center lg:text-left">
            <h2 className="font-poppins font-semibold text-[28px] md:text-[46px] leading-[1.3] md:leading-[59px] tracking-[-0.01em] text-[#292D77] mb-6 md:mb-8">
              Commercial Kitchen &amp; Refrigeration<br className="hidden md:block" />
              Equipment <span className="text-[#EC1C24]">Solutions in Kerala</span>
            </h2>

            <p className="font-poppins font-normal text-[16px] md:text-[18px] leading-[1.6] md:leading-[29px] tracking-[0.015em] text-[#000000] text-justify mb-[30px] md:mb-[40px]">
              Maxsel Agencies provides professional equipment solutions for hotels, restaurants, bakeries, cafés, supermarkets and other food businesses. With a wide range of commercial kitchen, bakery, refrigeration and professional coffee equipment from leading brands, we help businesses find the right equipment for their specific requirements. Our product range is designed to support businesses with reliable, efficient and practical equipment solutions for professional foodservice operations. From individual equipment needs to larger business requirements, Maxsel focuses on delivering suitable products and solutions based on each customer’s needs.
            </p>

            <Link
              href="/work"
              className="w-full sm:w-[278px] h-[58px] bg-[#FBBF24] hover:bg-[#F59E0B] transition-colors text-[#0F172A] font-medium text-[16px] rounded-[60px] flex items-center justify-center mx-auto lg:mx-0 cursor-pointer"
            >
              View Project Gallery
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
