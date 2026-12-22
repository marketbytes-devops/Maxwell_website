import React from "react";
import Link from "next/link";

export default function Insights() {
  const articles = [
    {
      tag: "Blog 01",
      title: "Choosing the Right Ventilation System for a Commercial Kitchen",
      description:
        "Understand the importance of proper kitchen ventilation and the key factors to consider when selecting a suitable ventilation system.",
      image: "/insights/ventilation.webp",
      link: "/work#insights",
    },
    {
      tag: "Blog 02",
      title: "Essential Maintenance Tips for Commercial Steam Ovens",
      description:
        "Discover practical maintenance practices that help keep commercial steam ovens clean, efficient and ready for daily operations.",
      image: "/insights/rename.webp",
      link: "/work#insights",
    },
    {
      tag: "Blog 03",
      title: "Planning an Efficient Food Preparation Area",
      description:
        "Explore important considerations for organizing food preparation spaces, improving workflow and making better use of available kitchen space.",
      image: "/insights/eco_design.webp",
      link: "/work#insights",
    },
  ];

  return (
    <section className="w-full py-20 bg-white font-poppins">
      <div className="container mx-auto px-4 xl:px-[80px] max-w-[1728px]">
        {/* Header Section */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-[50px] gap-6">
          <div className="flex flex-col max-w-[820px]">
            <h2 className="font-poppins font-semibold text-[28px] md:text-[42px] leading-[120%] text-[#0F172A] mb-[12px]">
              Insights &amp; Updates
            </h2>
            <p className="font-poppins font-normal text-[16px] md:text-[18px] leading-[155%] text-[#475569]">
              Explore useful insights, equipment guides, maintenance tips and industry updates to help you make informed decisions for your business.
            </p>
          </div>

          <Link
            href="/work#insights"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#EC1C24] hover:bg-[#d1151d] text-white font-medium text-[15px] transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <span>Read More Articles</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Link>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-[24px] w-full">
          {articles.map((article, index) => (
            <Link
              key={index}
              href={article.link}
              className="w-full min-h-[540px] rounded-[16px] border-[1px] border-[#E2E8F0] bg-white flex flex-col overflow-hidden group cursor-pointer hover:shadow-lg transition-all duration-300"
            >
              {/* Article Image */}
              <div className="w-full h-[290px] sm:h-[320px] lg:h-[340px] overflow-hidden shrink-0">
                <img
                  src={article.image}
                  alt={article.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>

              {/* Article Content */}
              <div className="flex flex-col p-[24px] flex-grow">
                {/* Tag */}
                <div className="flex items-center gap-[8px] text-[12px] font-semibold uppercase tracking-wider mb-[10px]">
                  <span className="text-[#EC1C24]">{article.tag}</span>
                </div>

                {/* Title */}
                <h3
                  className="font-bold text-[18px] leading-[140%] text-[#0F172A] mb-3 group-hover:text-[#EC1C24] transition-colors"
                  style={{ fontFamily: "'Sora', sans-serif" }}
                >
                  {article.title}
                </h3>

                {/* Description */}
                <p className="text-[#475569] text-[14px] leading-[160%] mb-5 flex-grow">
                  {article.description}
                </p>

                {/* Read Article Link */}
                <div className="mt-auto flex items-center gap-[6px] text-[#EC1C24] font-medium text-[14px]">
                  <span>Read Article</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
