import { CheckRounded } from '@mui/icons-material'
import { Box, Button, Container, Stack, Typography } from '@mui/material'
import { keyframes } from '@mui/system'
import { Link as RouterLink } from 'react-router-dom'
import { blazeOrange, canvas, rule } from '../theme'

type Stage = { title: string; detail: string; when?: string; state: 'done' | 'current' | 'next' }

// The hero shows the real journey every application takes, with the same stage names customers see later.
const STAGES: Stage[] = [
  { title: 'Application submitted', detail: 'Wealth Saver, joint account', when: '14 Mar, 09:12', state: 'done' },
  { title: 'Identity checked', detail: 'Passport and a recent bank statement', when: '14 Mar, 11:40', state: 'done' },
  { title: 'With our review team', detail: 'A compliance officer is reading your application now.', state: 'current' },
  { title: 'Decision', detail: "We'll email you as soon as it's made.", state: 'next' },
]

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(255, 90, 31, .45); }
  70% { box-shadow: 0 0 0 9px rgba(255, 90, 31, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 90, 31, 0); }
`

function Journey() {
  return (
    <Box sx={{ backgroundColor: '#FFFFFF', border: `1px solid ${rule}`, borderRadius: 4, p: { xs: 3, sm: 4 }, maxWidth: 460, width: '100%' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 3 }}>
        <Typography sx={{ fontWeight: 700 }}>Your application</Typography>
        <Typography variant="body2" color="text.secondary">Ref. WB-20417</Typography>
      </Box>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {STAGES.map((stage, index) => {
          const last = index === STAGES.length - 1
          return (
            <Box component="li" key={stage.title} sx={{ display: 'grid', gridTemplateColumns: '22px 1fr', columnGap: 2 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0,
                    ...(stage.state === 'done' && { backgroundColor: '#252525', color: '#FFFFFF' }),
                    ...(stage.state === 'current' && { backgroundColor: blazeOrange, animation: `${pulse} 2.4s ease-out 0.6s 3` }),
                    ...(stage.state === 'next' && { border: `1.5px dashed #BDBCB6` }),
                  }}
                >
                  {stage.state === 'done' && <CheckRounded sx={{ fontSize: 14 }} />}
                  {stage.state === 'current' && <Box sx={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#FFFFFF' }} />}
                </Box>
                {!last && <Box sx={{ width: 1.5, flex: 1, minHeight: 28, my: 0.5, backgroundColor: stage.state === 'done' ? '#252525' : rule }} />}
              </Box>
              <Box sx={{ pb: last ? 0 : 2.5, pt: 0.1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                  <Typography sx={{ fontWeight: 650, color: stage.state === 'next' ? 'text.secondary' : 'text.primary' }}>{stage.title}</Typography>
                  {stage.when && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{stage.when}</Typography>}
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

const CHECKLIST = [
  { title: 'Photo ID', text: 'A passport or driving licence that is still in date.' },
  { title: 'Proof of address', text: 'A utility bill or bank statement from the last three months.' },
  { title: 'About ten minutes', text: 'You can save a draft and come back to it at any point.' },
]

export default function LandingPage() {
  return (
    <>
      <Box component="section" sx={{ backgroundColor: canvas, borderBottom: `1px solid ${rule}` }}>
        <Container maxWidth="lg" sx={{ py: { xs: 6, md: 11 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, gap: { xs: 6, md: 8 }, alignItems: 'center' }}>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 750, fontSize: { xs: '2.4rem', sm: '3rem', md: '3.5rem' }, lineHeight: 1.04, letterSpacing: '-0.035em', maxWidth: '15ch' }}>
              Open your wealth account and always know where it stands.
            </Typography>
            <Typography sx={{ color: 'text.secondary', fontSize: { xs: '1.05rem', md: '1.15rem' }, lineHeight: 1.6, maxWidth: '46ch', mt: 3 }}>
              Choose a product, upload your ID, and follow every step of our review. If we need anything else, we'll tell you exactly what and why.
            </Typography>
            <Stack direction="row" spacing={1.5} useFlexGap sx={{ mt: 4, flexWrap: 'wrap' }}>
              <Button component={RouterLink} to="/register" variant="contained" size="large">Start your application</Button>
              <Button component={RouterLink} to="/login" variant="outlined" size="large">I already have an account</Button>
            </Stack>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: { md: 'flex-end' } }}>
            <Journey />
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg" component="section" sx={{ py: { xs: 6, md: 9 } }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 2fr' }, gap: { xs: 3, md: 8 } }}>
          <Box>
            <Typography component="h2" variant="h2">What you'll need</Typography>
            <Typography color="text.secondary" sx={{ mt: 1, maxWidth: '34ch' }}>Have these ready and most people finish in one sitting.</Typography>
          </Box>
          <Box component="dl" sx={{ m: 0 }}>
            {CHECKLIST.map((item) => (
              <Box key={item.title} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, gap: { xs: 0.5, sm: 3 }, py: 2.5, borderTop: `1px solid ${rule}`, '&:last-of-type': { borderBottom: `1px solid ${rule}` } }}>
                <Typography component="dt" sx={{ fontWeight: 650 }}>{item.title}</Typography>
                <Typography component="dd" sx={{ m: 0, color: 'text.secondary' }}>{item.text}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Container>
    </>
  )
}
