// Screens: the start page (no map), Insights (/updates), and the map tool. Subscribe is a pop-up over any of them.
// With `gate: map` (content/site.yaml), a not-yet-subscribed reader who opens a map link sees the start page with the
// pop-up open, and goes on into the map once they're in. Before launch (`launched: false`), the map's and Insights'
// addresses show the "Coming soon" page instead, and nothing is asked.
import { lazy, Suspense, useEffect } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { site } from './lib/content';
import { linkClick, parse, usePath } from './lib/router';
import { useApp } from './lib/store';
import { openSubscribe } from './lib/subscribe';
import ComingSoon from './components/ComingSoon';
import Landing from './components/Landing';
import Updates from './components/Updates';
import MapTool from './components/MapTool';
import SiteHeader from './components/SiteHeader';
import { SubscribeDialog } from './components/ui/subscribe-dialog';

// The platform's pages load on demand, so the start page stays small.
const Places = lazy(() => import('./components/place/Places'));
const PlacePage = lazy(() => import('./components/place/PlacePage'));
const StoryPlayer = lazy(() => import('./components/place/StoryPlayer'));
const Compare = lazy(() => import('./components/place/Compare'));
const Screen = lazy(() => import('./components/place/Screen'));
const Deal = lazy(() => import('./components/deal/Deal'));
const Address = lazy(() => import('./components/place/Address'));
const Me = lazy(() => import('./components/account/Me'));
const Consent = lazy(() => import('./components/account/Consent'));

/** Place pages, Find markets and Compare: open in development, and in production once the site has launched. */
const PLATFORM = ['places', 'place', 'screen', 'compare', 'deal', 'parcel'];

function Missing() {
  return (
    <div className="grid min-h-full place-items-center bg-[#fbfaf8] p-8 text-center">
      <div>
        <p className="text-caption font-semibold uppercase tracking-wide text-violet-700">404</p>
        <h1 className="mt-2 font-display text-[34px] font-bold text-slate-900">Nothing at this address.</h1>
        <a href="/" onClick={linkClick} className="mt-3 inline-block font-semibold text-violet-700 hover:underline">
          Back to the start
        </a>
      </div>
    </div>
  );
}

export default function App() {
  const path = usePath();
  const route = parse(path);
  const subscribed = useApp((s) => s.subscribed);
  const platform = PLATFORM.includes(route.name);
  const soon = !site.launched && (route.name === 'map' || route.name === 'updates' || (platform && !import.meta.env.DEV));
  const asked = site.launched && route.name === 'map' && site.gate === 'map' && !subscribed;
  const target = route.name === 'map' ? `/map${route.layer ? `/${route.layer}` : ''}` : null;

  useEffect(() => {
    if (asked && target) openSubscribe(target);
  }, [asked, target]);
  useEffect(() => {
    if (route.name === 'subscribe') openSubscribe(route.next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.name]);

  let screen: React.ReactNode;
  if (soon) screen = <ComingSoon what={route.name === 'map' ? 'map' : platform ? 'places' : 'insights'} />;
  else if (route.name === 'map' && !asked) screen = <MapTool focus={route.layer} />;
  else if (route.name === 'updates') screen = <Updates />;
  else if (route.name === 'places') screen = <Places />;
  else if (route.name === 'place') screen = route.view === 'story' ? <StoryPlayer token={route.token} kind={(route.kind as 'full') ?? 'full'} /> : <PlacePage token={route.token} print={route.view === 'print'} />;
  else if (route.name === 'screen') screen = <Screen />;
  else if (route.name === 'compare') screen = <Compare places={route.places} base={route.base} />;
  else if (route.name === 'deal') screen = <Deal />;
  else if (route.name === 'parcel') screen = <Address address={route.address} />;
  // Accounts and the MCP sign-in work before launch too: connecting an AI model doesn't need the public pages.
  else if (route.name === 'me') screen = <Me />;
  else if (route.name === 'consent') screen = <Consent />;
  else if (route.name === 'missing') screen = <Missing />;
  else screen = <Landing />;
  // One header, in the same place on every page. Only the map tool goes without: it is a full-screen tool.
  const mapTool = (route.name === 'map' && !asked && !soon) || (route.name === 'place' && route.view !== 'sheet' && !soon);
  return (
    <>
      {!mapTool && <SiteHeader current={route.name === 'map' ? 'map' : route.name === 'updates' ? 'updates' : route.name === 'me' ? 'me' : platform ? 'places' : undefined} />}
      <Suspense fallback={<div className="grid min-h-full place-items-center text-slate-400">Loading…</div>}>{screen}</Suspense>
      <SubscribeDialog />
      <SpeedInsights />
    </>
  );
}
