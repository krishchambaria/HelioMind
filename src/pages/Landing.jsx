import { Link } from 'react-router-dom';
import LandingFooter from '../landing/LandingFooter';
import LandingHeader from '../landing/LandingHeader';
import LandingPhoto from '../landing/LandingPhoto';
import LandingScreenshot from '../landing/LandingScreenshot';
import RouteMotion from '../components/RouteMotion';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-helio-cyan';
const primary = `inline-flex items-center justify-center rounded-md bg-helio-amber px-5 py-3 text-sm font-semibold text-helio-bg ${focus}`;
const secondary = `inline-flex items-center justify-center rounded-md border border-helio-border px-5 py-3 text-sm font-medium text-helio-text ${focus}`;
const label = 'font-mono text-[11px] uppercase tracking-wider text-helio-muted';
const h2 = 'mt-3 text-3xl font-semibold leading-tight tracking-tight text-helio-text sm:text-4xl';
const body = 'text-base leading-relaxed text-helio-muted';
const wrap = 'mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24';

const ABOUT = [
  ['Solar energy monitoring', 'Reads voltage, current, power and energy from your ESP32 sensor feed and shows them in Live Monitoring.'],
  ['Generation prediction', 'A machine-learning model estimates a month of solar generation from the year and month you choose.'],
  ['Consumption tracking', 'You enter your monthly consumption, and HelioMind sets it against the predicted generation.'],
  ['Historical records', 'Every saved prediction is kept with its prediction date and the month it was made for.'],
  ['Estimated savings', 'Savings are calculated estimates from your inputs. They are not verified electricity-bill savings.'],
  ['Credit tracking', 'Credits used are recorded with each prediction, so you can see how they affect the energy balance.'],
];

const MEASURED = [
  ['Solar Voltage', 'V'],
  ['Current', 'mA'],
  ['Power', 'W'],
  ['Energy Generated', 'kWh'],
];

const PREDICTION_INPUTS = ['Year and month', 'Monthly energy consumption', 'Existing credits', 'Electricity tariff per kWh'];
const PREDICTION_OUTPUTS = [
  ['Predicted energy generation', 'The model’s estimate for the month, in kWh.'],
  ['Energy balance', 'Predicted generation compared with your consumption.'],
  ['Grid energy requirement', 'Energy still needed from the grid after solar and credits.'],
  ['Credits used', 'Energy credits applied against the shortfall.'],
  ['Estimated savings', 'A calculated estimate in rupees, based on your tariff.'],
];

const DASHBOARD = [
  'View previous prediction records',
  'Track energy consumption',
  'Compare predicted generation',
  'View credits used',
  'Review estimated savings',
  'See current-month usage',
];

const STEPS = [
  ['Create an account', 'Register with your email. Your records are tied to your account and are not visible to other users.'],
  ['Connect and enter your data', 'Enter prediction inputs, or open Live Monitoring to view the sensor readings that are available.'],
  ['Monitor and review', 'Follow solar performance, then review your predictions and historical records on the Dashboard.'],
];

export default function Landing() {
  return (
    <RouteMotion>
    <div className="min-h-full bg-helio-bg text-helio-text">
      <LandingHeader />
      <main>
        {/* Hero */}
        <section data-reveal id="home" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 sm:pt-20">
            <p className={label}>Solar energy management</p>
            <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-[1.08] tracking-tight text-helio-text sm:text-6xl">
              Smarter Solar Energy Management Starts Here.
            </h1>
            <p className={`mt-6 max-w-2xl text-lg ${body}`}>
              Monitor your solar system in real time, predict energy generation with machine learning, and understand
              your energy usage through one intelligent platform.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className={primary}>Get Started</Link>
              <a href="#features" className={secondary}>Explore Features</a>
            </div>
          </div>
          <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
            <LandingPhoto
              src="/landing/hero-solar-research.jpg"
              alt="Two researchers examining solar panels outdoors under a cloudy sky at a photovoltaic test facility"
              credit="Researchers examine solar panels at Sandia National Laboratories’ Photovoltaic Systems Evaluation Laboratory. Photo: U.S. Department of Energy, public domain."
              imgClassName="aspect-[16/9] max-h-[34rem] sm:aspect-[21/9]"
            />
          </div>
        </section>

        {/* About */}
        <section id="about" className="scroll-mt-16 border-t border-helio-border bg-helio-sidebar">
          <div className={wrap}>
            <div className="grid gap-10 lg:grid-cols-[2fr_3fr]">
              <div>
                <p className={label}>About HelioMind</p>
                <h2 className={h2}>One place for your solar data.</h2>
                <p className={`mt-5 ${body}`}>
                  HelioMind brings together what your solar system is doing now, what it is expected to produce, and
                  what you have used and saved over time.
                </p>
              </div>
              <dl className="border-t border-helio-border">
                {ABOUT.map(([term, text]) => (
                  <div key={term} className="grid gap-1 border-b border-helio-border py-5 sm:grid-cols-[13rem_1fr] sm:gap-6">
                    <dt className="text-sm font-semibold text-helio-text">{term}</dt>
                    <dd className="text-sm leading-relaxed text-helio-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <div id="features" className="scroll-mt-16">
          {/* Live monitoring */}
          <section data-reveal id="live-monitoring" className="border-t border-helio-border">
            <div className={wrap}>
              <div className="grid items-center gap-10 lg:grid-cols-[2fr_3fr] lg:gap-14">
                <div>
                  <p className={label}>Live monitoring</p>
                  <h2 className={h2}>Your Solar System. Live.</h2>
                  <p className={`mt-5 ${body}`}>
                    Displays real-time solar panel voltage, current (mA), power and energy generation from your
                    ESP32 sensor data, with a performance chart and sensor status alongside.
                  </p>
                  <dl className="mt-8 border-t border-helio-border">
                    {MEASURED.map(([name, unit]) => (
                      <div key={name} className="flex items-baseline justify-between border-b border-helio-border py-3">
                        <dt className="text-sm font-semibold text-helio-text">{name}</dt>
                        <dd className="font-mono text-sm text-helio-muted">{unit}</dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="mt-6 space-y-2 text-sm leading-relaxed text-helio-muted">
                    <li>Voltage, current and power charted over time</li>
                    <li>Connection, data source and sensor availability status</li>
                    <li>Values come from sensor measurements, not estimates</li>
                  </ul>
                  <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link to="/register" className={primary}>Explore Live Monitoring</Link>
                    <Link to="/login" state={{ from: { pathname: '/live-monitoring' } }} className={`text-sm text-helio-muted underline ${focus}`}>
                      Already registered? Login
                    </Link>
                  </div>
                  <p className="mt-3 text-xs text-helio-muted">Live readings are private to your account and are shown after you sign in.</p>
                </div>
                <LandingScreenshot
                  src="/landing/live-monitoring-dashboard.png"
                  alt="HelioMind Live Monitoring dashboard showing voltage, current, power and energy generated cards, a power performance chart, and a system status panel"
                  width={1737}
                  height={906}
                  caption="The HelioMind Live Monitoring dashboard."
                />
              </div>
            </div>
          </section>

          {/* Prediction */}
          <section data-reveal id="prediction" className="border-t border-helio-border bg-helio-sidebar">
            <div className={wrap}>
              <div className="grid items-center gap-10 lg:grid-cols-[3fr_2fr] lg:gap-14">
                <LandingScreenshot
                  src="/landing/prediction-dashboard.png"
                  alt="HelioMind Prediction dashboard with year, month, usage, credits and tariff inputs, and results for predicted generation, energy balance, credits, grid energy and estimated savings"
                  width={1260}
                  height={646}
                  caption="The HelioMind Prediction dashboard."
                  className="order-last lg:order-first"
                />
                <div>
                  <p className={label}>Machine-learning prediction</p>
                  <h2 className={h2}>Predict Your Solar Energy Generation.</h2>
                  <p className={`mt-5 ${body}`}>
                    Uses our machine-learning model to predict solar energy generation from the inputs you provide,
                    then works out what that means for your energy balance.
                  </p>
                  <h3 className="mt-8 text-sm font-semibold text-helio-text">You enter</h3>
                  <ul className="mt-3 border-t border-helio-border">
                    {PREDICTION_INPUTS.map((t) => (
                      <li key={t} className="border-b border-helio-border py-2.5 text-sm text-helio-muted">{t}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-12">
                <h3 className="text-sm font-semibold text-helio-text">You get</h3>
                <dl className="mt-3 grid gap-x-10 border-t border-helio-border md:grid-cols-2">
                  {PREDICTION_OUTPUTS.map(([term, text]) => (
                    <div key={term} className="grid gap-1 border-b border-helio-border py-3 sm:grid-cols-[12rem_1fr] sm:gap-6">
                      <dt className="text-sm font-semibold text-helio-text">{term}</dt>
                      <dd className="text-sm text-helio-muted">{text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="mt-8 max-w-3xl text-sm leading-relaxed text-helio-muted">
                Predictions are estimates. HelioMind does not guarantee actual generation or savings.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link to="/register" className={primary}>Try Prediction</Link>
                <Link to="/login" state={{ from: { pathname: '/prediction' } }} className={`text-sm text-helio-muted underline ${focus}`}>
                  Already registered? Login
                </Link>
              </div>
            </div>
          </section>

          {/* Dashboard and history */}
          <section data-reveal id="dashboard" className="border-t border-helio-border">
            <div className={wrap}>
              <div className="grid gap-10 lg:grid-cols-[3fr_2fr] lg:gap-14">
                <div>
                  <p className={label}>Dashboard and history</p>
                  <h2 className={h2}>Every prediction, on record.</h2>
                  <p className={`mt-5 max-w-2xl ${body}`}>
                    Each prediction you save stays in your history. The Dashboard lists them newest first, with the
                    date you made it and the month it was made for, and charts consumption, predicted generation,
                    credits used and estimated savings by month.
                  </p>
                  <p className={`mt-4 max-w-2xl ${body}`}>
                    A new account starts empty. Nothing appears on your Dashboard until you save a prediction or
                    record your own data.
                  </p>
                </div>
                <ul className="border-t border-helio-border self-start">
                  {DASHBOARD.map((t) => (
                    <li key={t} className="border-b border-helio-border py-3 text-sm text-helio-text">{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>

        {/* How it works */}
        <section data-reveal id="how-it-works" className="scroll-mt-16 border-t border-helio-border bg-helio-sidebar">
          <div className={wrap}>
            <p className={label}>How it works</p>
            <h2 className={h2}>Three steps.</h2>
            <ol className="mt-10 border-t border-helio-border">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="grid gap-2 border-b border-helio-border py-7 sm:grid-cols-[6rem_18rem_1fr] sm:gap-6">
                  <span className="font-mono text-3xl text-helio-amber">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="text-lg font-semibold text-helio-text">{title}</h3>
                  <p className="text-sm leading-relaxed text-helio-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Final call to action */}
        <section data-reveal className="border-t border-helio-border">
          <div className={wrap}>
            <h2 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-helio-text sm:text-5xl">
              Make Better Decisions With Your Solar Energy Data.
            </h2>
            <p className={`mt-5 max-w-2xl text-lg ${body}`}>
              Start monitoring, predicting and understanding your solar energy performance with HelioMind.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className={primary}>Create Account</Link>
              <Link to="/login" className={secondary}>Login</Link>
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
    </RouteMotion>
  );
}
