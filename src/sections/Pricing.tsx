import { Icon } from '../components/Icon.tsx'
import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { carePlan, carePlanLink, formatRM, planLink, plans, pricingSection } from '../content/pricing.ts'

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="relative bg-mist pt-28 pb-20 lg:py-32">
      <div className="wrap">
        <div className="grid gap-8 lg:grid-cols-12">
          <SectionHeader id="pricing-title" section="pricing" heading={pricingSection.heading} className="lg:col-span-9" />
          <Stage section="pricing" side="corner" className={`${mobileStage('corner')} lg:relative lg:inset-auto lg:col-span-3 lg:h-36 lg:w-auto`} />
        </div>

        <ul className="mt-14 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <li
              key={plan.id}
              className={`relative flex flex-col rounded-card bg-white p-7 md:p-8 ${plan.popular ? 'shadow-sticker ring-2 ring-ink' : 'ring-1 ring-line'}`}
              data-reveal
            >
              <h3 className="text-h3">{plan.name}</h3>
              {plan.popular && (
                // sits on the card's top edge so the three titles and prices stay aligned
                <span className="stk stk-sm stk-blue tilt-r2 absolute -top-4 left-7 md:left-8">
                  {pricingSection.popularBadge}
                </span>
              )}
              <p className="mt-2 text-sm text-soft">{plan.tagline}</p>
              <p className="mt-6">
                <span className="text-sm text-soft">from </span>
                {/* one line in every card: the section heading size is too wide for "RM 8,000" here */}
                <span className="font-display text-[2.75rem] leading-none tracking-[-0.025em] whitespace-nowrap text-ink">{formatRM(plan.price)}</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm text-ink">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-3">
                    <Icon name="check" className="mt-0.5 size-4 shrink-0 text-blue" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <a
                className={`btn mt-8 w-full ${plan.popular ? 'btn-primary' : 'btn-secondary'}`}
                href={planLink(plan)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {plan.cta}
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-col gap-6 rounded-card bg-white p-7 ring-1 ring-line md:flex-row md:items-center md:justify-between md:p-8" data-reveal>
          <div className="max-w-2xl">
            <h3 className="text-h3">{carePlan.name}</h3>
            <p className="mt-2 text-soft">{carePlan.copy}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 md:items-end">
            <p>
              <span className="font-display text-h3">{formatRM(carePlan.price)}</span>
              <span className="text-sm text-soft"> / month</span>
            </p>
            <a className="btn btn-secondary" href={carePlanLink()} target="_blank" rel="noopener noreferrer">
              {carePlan.cta}
            </a>
          </div>
        </div>

        <p className="mt-8 max-w-3xl text-sm text-soft">{pricingSection.footnote}</p>
      </div>
    </section>
  )
}
