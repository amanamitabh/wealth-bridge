import {
  ArrowForwardRounded,
  CheckCircleRounded,
  DescriptionRounded,
  ShieldOutlined,
  TimelineRounded,
} from '@mui/icons-material'
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

const processSteps = [
  { icon: <DescriptionRounded />, title: 'Apply online', text: 'Choose a product and complete your secure application.' },
  { icon: <ShieldOutlined />, title: 'Verify identity', text: 'Upload and review the documents needed for your KYC check.' },
  { icon: <TimelineRounded />, title: 'Track progress', text: 'Follow every decision and receive clear status updates.' },
]

export default function LandingPage() {
  return (
    <Box>
      <Box component="section" sx={{ background: 'linear-gradient(135deg, #252525 0%, #343434 58%, #4A3025 100%)', color: 'white', overflow: 'hidden', position: 'relative', minHeight: 580, display: 'flex', alignItems: 'center' }}>
        <Box aria-hidden="true" sx={{ position: 'absolute', width: 520, height: 520, borderRadius: '50%', right: -180, top: -190, border: '120px solid rgba(255, 90, 31, 0.16)' }} />
        <Container maxWidth="lg" sx={{ position: 'relative', py: { xs: 8, md: 10 } }}>
          <Box sx={{ maxWidth: 760 }}>
            <Typography sx={{ color: '#FF7A47', fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', mb: 2 }}>
              Wealth onboarding, simplified
            </Typography>
            <Typography component="h1" variant="h1" sx={{ fontSize: { xs: '3rem', md: '4.7rem' }, maxWidth: 760 }}>
              Start building your financial future.
            </Typography>
            <Typography sx={{ color: '#D9D9D5', fontSize: { xs: '1.05rem', md: '1.25rem' }, lineHeight: 1.7, maxWidth: 650, mt: 3, mb: 4 }}>
              A clear, secure path from application to approval—with your documents, status, and next steps in one place.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button component={RouterLink} to="/register" variant="contained" size="large" endIcon={<ArrowForwardRounded />}>Start an application</Button>
              <Button component={RouterLink} to="/login" variant="outlined" size="large" sx={{ color: 'white', borderColor: 'rgba(255,255,255,.35)', '&:hover': { borderColor: 'white', background: 'rgba(255,255,255,.06)' } }}>Sign in</Button>
            </Stack>
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 7, md: 10 } }}>
        <Stack spacing={1.5} sx={{ mb: 5, textAlign: 'center', alignItems: 'center' }}>
          <Typography sx={{ color: 'primary.main', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>A simpler process</Typography>
          <Typography component="h2" variant="h2" sx={{ fontSize: { xs: '2rem', md: '2.75rem' } }}>From application to approval</Typography>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
          {processSteps.map((step, index) => (
            <Card key={step.title} sx={{ height: '100%', position: 'relative', overflow: 'visible' }}>
              <CardContent sx={{ p: 3.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                  <Box sx={{ width: 52, height: 52, borderRadius: 3, display: 'grid', placeItems: 'center', background: 'rgba(255,90,31,.10)', color: 'primary.main' }}>{step.icon}</Box>
                  <Typography sx={{ color: '#DADAD5', fontWeight: 800, fontSize: '2.2rem' }}>0{index + 1}</Typography>
                </Box>
                <Typography variant="h5" sx={{ mb: 1, fontWeight: 800 }}>{step.title}</Typography>
                <Typography sx={{ color: 'text.secondary', lineHeight: 1.75 }}>{step.text}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Card sx={{ mt: 4, background: '#252525', color: 'white' }}>
          <CardContent sx={{ p: { xs: 3, md: 4 }, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { md: 'center' }, justifyContent: 'space-between', gap: 3 }}>
            <Box sx={{ display: 'flex', direction: 'row', alignItems: 'center', gap: 2 }}>
              <CheckCircleRounded sx={{ color: '#FF5A1F', fontSize: 38 }} />
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>Secure by design</Typography>
                <Typography sx={{ color: '#BEBEB8', mt: 0.5 }}>Protected access, private document storage, and clear review trails.</Typography>
              </Box>
            </Box>
            <Button component={RouterLink} to="/login" variant="contained" sx={{ flexShrink: 0 }}>Access your account</Button>
          </CardContent>
        </Card>
      </Container>
    </Box>
  )
}
