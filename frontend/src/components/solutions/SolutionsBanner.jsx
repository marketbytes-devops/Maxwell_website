"use client";

import React from "react";

export default function SolutionsBanner({ onGetStarted }) {
  return (
    <section className="w-full flex justify-center bg-[#0F172A] relative overflow-hidden">
      {/* Main Banner Container: 1728px x 801.36px */}
      <div
        className="w-full max-w-[1728px] min-h-[580px] sm:min-h-[680px] lg:h-[801.36px] relative flex flex-col justify-center px-6 sm:px-12 md:px-16 xl:px-[100px] py-16 lg:py-0 font-poppins bg-cover bg-center"
        style={{
          backgroundImage: `url('/images/solutions/industries_banner.jpg')`,
        }}
      >
        {/* Dark Contrast Gradient Overlay */}
        <div
          className="absolute inset-0 pointer-events-none select-none z-0"
          style={{
            background:
              "linear-gradient(95deg, rgba(15, 23, 42, 0.88) 0%, rgba(15, 23, 42, 0.65) 55%, rgba(15, 23, 42, 0.35) 100%)",
          }}
        />

        {/* Content Container (Left Aligned) */}
        <div className="relative z-10 flex flex-col max-w-[850px]">
          {/* Main Title */}
          <h1
            className="text-white text-3xl sm:text-4xl md:text-5xl lg:text-[56px] font-bold leading-[1.12] tracking-tight drop-shadow-xs"
            style={{ fontFamily: "'Poppins', sans-serif" }}
          >
            Equipment Solutions <br />
            for Every Industry
          </h1>

          {/* Subtitle Description */}
          <p
            className="text-white/90 text-sm sm:text-base md:text-[17px] leading-[1.65] max-w-[720px] font-normal mt-5 mb-8 drop-shadow-xs"
            style={{ fontFamily: "'Poppins', sans-serif" }}
          >
            At Maxsel Agencies, we provide professional equipment solutions for the diverse needs of the hospitality and foodservice industry. From commercial kitchens and bakeries to cafés, supermarkets, and ice cream businesses, our wide product range supports different business requirements. With established brands and a customer-focused approach, we help businesses explore suitable equipment for their space, capacity, and operational needs.
          </p>

          {/* Action Button */}
          <div>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center justify-center h-[50px] px-8 bg-[#E11D48] hover:bg-[#be123c] active:scale-[0.98] text-white font-semibold text-[15px] sm:text-[16px] rounded-[10px] shadow-md hover:shadow-lg transition-all cursor-pointer"
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              Get Started for Free
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
