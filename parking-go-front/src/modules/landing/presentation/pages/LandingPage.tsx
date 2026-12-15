import { Navbar } from '../components/Navbar';
import { Calculator } from '../components/Calculator';
import { InteractiveMap } from '../components/InteractiveMap';
import { FeaturedParkingsCarousel } from '../components/FeaturedParkingsCarousel.tsx';
import { AnimatedCarAssistant } from '../components/AnimatedCarAssistant';

// Nuevos componentes importados
import { HeroSection } from '../components/HeroSection';
import { HowItWorksSection } from '../components/HowItWorksSection';
import { MobileShowcaseSection } from '../components/MobileShowcaseSection';
import { ExploreParkingTypesSection } from '../components/ExploreParkingTypesSection';
import { CroquisSection } from '../components/CroquisSection';
import { RolesSection } from '../components/RolesSection';
import { PlansSection } from '../components/PlansSection';
import { CtaBannerSection } from '../components/CtaBannerSection';
import { Footer } from '../components/Footer';
import { ContactSection } from '../components/ContactSection';

// Hooks
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useRoleTabs } from '../hooks/useRoleTabs';
import { useParkingCatalog } from '../../application/useParkingCatalog';

export function LandingPage() {
    useScrollReveal();
    useRoleTabs();
    const catalog = useParkingCatalog();

    return (
        <>
            <Navbar />

            <main className="landing-main">
                <HeroSection />
                <FeaturedParkingsCarousel catalog={catalog} />
                <HowItWorksSection />
                <MobileShowcaseSection />
                <ExploreParkingTypesSection />
                <CroquisSection />
                <InteractiveMap catalog={catalog} />
                <RolesSection />
                <Calculator />
                <PlansSection />
                <CtaBannerSection />
                <ContactSection />
            </main>

            <Footer />
            <AnimatedCarAssistant />
        </>
    );
}
