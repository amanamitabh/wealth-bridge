import { CheckRounded } from '@mui/icons-material'
import { Box, Button, Container, Stack, Typography } from '@mui/material'
import { keyframes } from '@mui/system'
import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { blazeOrange, canvas, mineShaft, muted, rule } from '../theme'

/* ------------------------------------------------------------------ hero */

type Stage = { title: string; detail: string; when?: string }

// The same stage names customers see on their own Applications page later.
const STAGES: Stage[] = [
  { title: 'Application submitted', detail: 'Wealth Saver, joint account', when: '14 Mar, 09:12' },
  { title: 'Identity checked', detail: 'Passport and a recent bank statement', when: '14 Mar, 11:40' },
  { title: 'With our review team', detail: 'A compliance officer is reading your application now.' },
  { title: 'Decision', detail: "We'll email you as soon as it's made." },
]

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(255, 90, 31, .45); }
  70% { box-shadow: 0 0 0 9px rgba(255, 90, 31, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 90, 31, 0); }
`
const rise = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
`

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The page's one moment of motion: the application moves from ID checks into review, then a note from the team arrives. */
function useJourneyStep() {
  const [current, setCurrent] = useState(() => (prefersReducedMotion() ? 2 : 1))
  useEffect(() => {
    if (current !== 1) return
    const timer = window.setTimeout(() => setCurrent(2), 1100)
    return () => window.clearTimeout(timer)
  }, [current])
  return current
}

function Journey({ current }: { current: number }) {
  return (
    <Box sx={{ position: 'relative', backgroundColor: '#FFFFFF', border: `1px solid ${rule}`, borderRadius: 4, p: { xs: 3, sm: 4 }, width: '100%', boxShadow: `0 1px 2px rgba(37,37,37,.04), 0 12px 32px -12px rgba(37,37,37,.12)` }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 3 }}>
        <Typography sx={{ fontWeight: 700 }}>Your application</Typography>
        <Typography variant="body2" color="text.secondary">Ref. WB-20417</Typography>
      </Box>
      <Box component="ol" aria-label="Example application progress" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {STAGES.map((stage, index) => {
          const state = index < current ? 'done' : index === current ? 'current' : 'next'
          const last = index === STAGES.length - 1
          return (
            <Box component="li" key={stage.title} sx={{ display: 'grid', gridTemplateColumns: '22px 1fr', columnGap: 2 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0,
                    transition: 'background-color 300ms ease, border-color 300ms ease',
                    ...(state === 'done' && { backgroundColor: mineShaft, color: '#FFFFFF' }),
                    ...(state === 'current' && { backgroundColor: blazeOrange, animation: `${pulse} 2.4s ease-out 0.4s 3` }),
                    ...(state === 'next' && { border: '1.5px dashed #BDBCB6' }),
                  }}
                >
                  {state === 'done' && <CheckRounded sx={{ fontSize: 14 }} />}
                  {state === 'current' && <Box sx={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#FFFFFF' }} />}
                </Box>
                {!last && <Box sx={{ width: 1.5, flex: 1, minHeight: 28, my: 0.5, backgroundColor: state === 'done' ? mineShaft : rule, transition: 'background-color 300ms ease' }} />}
              </Box>
              <Box sx={{ pb: last ? 0 : 2.5, pt: 0.1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                  <Typography sx={{ fontWeight: 650, color: state === 'next' ? 'text.secondary' : 'text.primary', transition: 'color 300ms ease' }}>{stage.title}</Typography>
                  {stage.when && state === 'done' && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{stage.when}</Typography>}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{stage.detail}</Typography>
              </Box>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

/** A message from the review team, pinned to the corner of the journey card. */
function ReviewerNote({ show }: { show: boolean }) {
  return (
    <Box
      aria-hidden={!show}
      sx={{
        position: { xs: 'static', md: 'absolute' },
        left: { md: -64 }, top: { md: 'calc(100% - 28px)' },
        mt: { xs: 2, md: 0 },
        width: { xs: '100%', md: 300 },
        backgroundColor: mineShaft, color: '#FFFFFF', borderRadius: 3, p: 2.25,
        zIndex: 2,
        boxShadow: '0 16px 32px -14px rgba(37,37,37,.45)',
        visibility: show ? 'visible' : 'hidden',
        animation: show ? `${rise} 420ms cubic-bezier(.2,.7,.2,1) both` : 'none',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: blazeOrange }} />
        <Typography variant="body2" sx={{ fontWeight: 650 }}>Amara, compliance team</Typography>
      </Box>
      <Typography variant="body2" sx={{ color: 'rgba(255,255,255,.82)', lineHeight: 1.5 }}>
        Thanks, Sam. Your statement looks good. I'm checking the joint account details and will have an answer for you this afternoon.
      </Typography>
    </Box>
  )
}

/* ------------------------------------------------------------- sections */

const PRODUCTS = [
  { name: 'Everyday Current Account', text: 'A simple account for day-to-day banking, with no minimum income.', who: 'Open to everyone' },
  { name: 'Wealth Saver', text: 'A savings account for a goal a few years away, like a deposit or school fees.', who: 'Income of 25,000 or more' },
  { name: 'Premier Investment', text: 'A managed investment portfolio, reviewed with you by our team.', who: 'Income of 75,000 or more' },
]

const CHECKLIST = [
  { title: 'Photo ID', text: 'A passport or driving licence that is still in date.' },
  { title: 'Proof of address', text: 'A utility bill or bank statement from the last three months.' },
  { title: 'About ten minutes', text: 'You can save a draft and come back to it at any point.' },
]

const PRIVACY = [
  { title: 'Encrypted from the moment you upload', text: 'Files are encrypted on the way to us and while they are stored.' },
  { title: 'Only compliance can see them', text: 'Your documents sit in private storage. Each time someone views one, it is logged.' },
  { title: 'Kept out of automated tools', text: 'If our support team uses software to summarise a conversation, your name, numbers and addresses are masked first.' },
]

function SectionHeading({ title, text }: { title: string; text?: string }) {
  return (
    <Box>
      <Typography component="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.1rem' }, fontWeight: 720, letterSpacing: '-0.025em', lineHeight: 1.1, maxWidth: '18ch' }}>{title}</Typography>
      {text && <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: '38ch', lineHeight: 1.6 }}>{text}</Typography>}
    </Box>
  )
}

function RuledList({ items, columns = '220px 1fr' }: { items: { title: string; text: string; aside?: string }[]; columns?: string }) {
  return (
    <Box component="dl" sx={{ m: 0 }}>
      {items.map((item) => (
        <Box key={item.title} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: columns }, gap: { xs: 0.5, sm: columns === '1fr' ? 0.5 : 3 }, py: columns === '1fr' ? 2 : 2.75, borderTop: `1px solid ${rule}`, '&:last-of-type': { borderBottom: `1px solid ${rule}` } }}>
          <Typography component="dt" sx={{ fontWeight: 650 }}>{item.title}</Typography>
          <Typography component="dd" sx={{ m: 0, color: 'text.secondary' }}>{item.text}</Typography>
          {item.aside && <Typography component="dd" sx={{ m: 0, fontWeight: 600, fontSize: '0.875rem', textAlign: { sm: 'right' }, whiteSpace: 'nowrap' }}>{item.aside}</Typography>}
        </Box>
      ))}
    </Box>
  )
}

/* ----------------------------------------------------------------- page */

export default function LandingPage() {
  const current = useJourneyStep()

  return (
    <>
      <Box component="section" sx={{ position: 'relative', zIndex: 1, backgroundColor: canvas, borderBottom: `1px solid ${rule}` }}>
        <Container maxWidth="lg" sx={{ pt: { xs: 6, md: 9 }, pb: { xs: 6, md: 13 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, gap: { xs: 6, md: 10 }, alignItems: 'center' }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 750, fontSize: { xs: '2.4rem', sm: '3rem', md: '3.6rem' }, lineHeight: 1.02, letterSpacing: '-0.035em', maxWidth: '15ch' }}>
              Open your wealth account and always know where it stands.
            </Typography>
            <Typography sx={{ color: 'text.secondary', fontSize: { xs: '1.05rem', md: '1.15rem' }, lineHeight: 1.6, maxWidth: '46ch', mt: 3 }}>
              Choose a product, upload your ID, and follow every step of our review. If we need anything else, a real person tells you exactly what and why.
            </Typography>
            <Stack direction="row" spacing={1.5} useFlexGap sx={{ mt: 4, flexWrap: 'wrap' }}>
              <Button component={RouterLink} to="/register" variant="contained" size="large">Start your application</Button>
              <Button component={RouterLink} to="/login" variant="outlined" size="large">I already have an account</Button>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5 }}>Free to apply. You can save a draft and finish later.</Typography>
          </Box>
          <Box sx={{ position: 'relative', maxWidth: 460, width: '100%', justifySelf: { md: 'end' } }}>
            <Journey current={current} />
            <ReviewerNote show={current >= 2} />
          </Box>
        </Container>
      </Box>

      <Box component="section" aria-labelledby="products-heading" sx={{ backgroundColor: '#FFFFFF' }}>
      <Container maxWidth="lg" sx={{ pt: { xs: 6, md: 10 }, pb: { xs: 6, md: 8 } }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 2fr' }, gap: { xs: 3, md: 8 } }}>
          <Box id="products-heading"><SectionHeading title="Three accounts, one application" text="Pick the one that fits. We check your income against the product before anyone reviews it, so you won't wait on an account you can't open." /></Box>
          <Box>
            {PRODUCTS.map((product) => (
              <Box
                key={product.name}
                component={RouterLink}
                to="/register"
                sx={{
                  display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr auto' }, gap: { xs: 1, sm: 4 }, alignItems: 'center',
                  py: 3, px: { sm: 2 }, mx: { sm: -2 }, borderTop: `1px solid ${rule}`, color: 'inherit', textDecoration: 'none',
                  transition: 'background-color 140ms ease',
                  '&:last-of-type': { borderBottom: `1px solid ${rule}` },
                  '&:hover': { backgroundColor: canvas },
                  '&:hover .product-name': { color: blazeOrange },
                  '&:focus-visible': { outline: `2px solid ${blazeOrange}`, outlineOffset: 2 },
                }}
              >
                <Box>
                  <Typography className="product-name" sx={{ fontSize: { xs: '1.2rem', md: '1.4rem' }, fontWeight: 700, letterSpacing: '-0.015em', transition: 'color 140ms ease' }}>{product.name}</Typography>
                  <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: '52ch' }}>{product.text}</Typography>
                </Box>
                <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: muted }}>{product.who}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Container>
      </Box>

      <Box component="section" aria-labelledby="clarity-heading" sx={{ backgroundColor: mineShaft, color: '#FFFFFF' }}>
        <Container maxWidth="lg" sx={{ py: { xs: 6, md: 8 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: { xs: 5, md: 10 }, alignItems: 'center' }}>
          <Box>
            <Typography id="clarity-heading" component="h2" sx={{ fontSize: { xs: '1.75rem', md: '2.4rem' }, fontWeight: 720, letterSpacing: '-0.03em', lineHeight: 1.08, maxWidth: '16ch' }}>
              No more "your application is being processed".
            </Typography>
            <Typography sx={{ mt: 2.5, color: 'rgba(255,255,255,.72)', maxWidth: '44ch', lineHeight: 1.65 }}>
              When something holds your application up, the person reviewing it writes to you directly. You'll see what they need, why they need it, and a button to send it, all on the same page.
            </Typography>
          </Box>
          <Box sx={{ backgroundColor: '#FFFFFF', color: mineShaft, borderRadius: 4, p: { xs: 2.5, sm: 3.5 }, maxWidth: 480, justifySelf: { md: 'end' }, width: '100%' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2 }}>
              <Typography sx={{ fontWeight: 700 }}>Premier Investment</Typography>
              <Box component="span" sx={{ fontSize: '0.78rem', fontWeight: 600, px: 1, py: 0.25, borderRadius: 1.5, backgroundColor: 'rgba(163,95,0,.1)', color: '#A35F00' }}>Action needed</Box>
            </Box>
            <Box sx={{ borderLeft: `3px solid ${blazeOrange}`, pl: 2, py: 0.25 }}>
              <Typography variant="body2" sx={{ fontWeight: 650 }}>We need something else from you</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.55 }}>
                The bank statement you sent is from January. Please upload one dated in the last three months so we can confirm your address.
              </Typography>
            </Box>
            <Box sx={{ mt: 2.5, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 28, px: 1.25, borderRadius: 1.5, backgroundColor: blazeOrange, color: '#FFFFFF', fontSize: '0.8rem', fontWeight: 600 }}>Upload documents</Box>
              <Typography variant="caption">Sent by Daniel, today at 10:24</Typography>
            </Box>
          </Box>
        </Container>
      </Box>

      <Box component="section" aria-labelledby="before-heading" sx={{ backgroundColor: canvas }}>
        <Container maxWidth="lg" sx={{ py: { xs: 6, md: 8 } }}>
          <Box id="before-heading" sx={{ mb: { xs: 3, md: 5 } }}>
            <SectionHeading title="Before you start" text="Have these ready and most people finish in one sitting. Here's what happens to them once you've sent them." />
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: { xs: 5, md: 8 } }}>
            <Box>
              <Typography component="h3" variant="h4" sx={{ mb: 1.5 }}>What you'll need</Typography>
              <RuledList items={CHECKLIST} columns="1fr" />
            </Box>
            <Box>
              <Typography component="h3" variant="h4" sx={{ mb: 1.5 }}>What happens to your documents</Typography>
              <RuledList items={PRIVACY} columns="1fr" />
            </Box>
          </Box>
        </Container>
      </Box>

      <Box component="section" sx={{ borderTop: `1px solid ${rule}`, backgroundColor: '#FFFFFF' }}>
        <Container maxWidth="lg" sx={{ py: { xs: 5, md: 6 }, display: 'flex', alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
          <Box>
            <Typography component="h2" sx={{ fontSize: { xs: '1.5rem', md: '1.9rem' }, fontWeight: 720, letterSpacing: '-0.025em', lineHeight: 1.15 }}>Ready when you are.</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75 }}>Create an account, then start with whichever product you like.</Typography>
          </Box>
          <Button component={RouterLink} to="/register" variant="contained" size="large">Start your application</Button>
        </Container>
      </Box>
    </>
  )
}
