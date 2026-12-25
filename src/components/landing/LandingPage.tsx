import React from 'react';
import './landing.css';
import './prismo.css';
import { LandingNav } from './LandingNav';
import { HeroSection } from './HeroSection';
import { StorySection } from './StorySection';
import { PainPointSection } from './PainPointSection';
import { ProofSection } from './ProofSection';
import { PricingSection } from './PricingSection';
import { AboutSection } from './AboutSection';
import { ComparisonSection } from './ComparisonSection';
import { DarkProductSection } from './DarkProductSection';
import { FeatureLab } from './FeatureLab';
import { IndustrySection } from './IndustrySection';
import { ContactSection } from './ContactSection';
import { FaqSection } from './FaqSection';
import { TrialAndFooter } from './LandingFooter';

export const LandingPage: React.FC = () => (
  <div className="story-site">
    <LandingNav />
    <main id="main">
      <HeroSection />
      <StorySection />
      <PainPointSection />
      <ProofSection />
      <PricingSection />
      <AboutSection />
      <ComparisonSection />
      <DarkProductSection />
      <FeatureLab />
      <IndustrySection />
      <ContactSection />
      <FaqSection />
    </main>
    <TrialAndFooter />
  </div>
);

export default LandingPage;
