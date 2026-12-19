import { ArrowBackRounded } from '@mui/icons-material'
import { Button, Container, Paper, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

export default function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Container maxWidth="sm" sx={{ py: { xs: 8, md: 12 } }}>
      <Paper sx={{ p: { xs: 3, md: 5 }, textAlign: 'center' }}>
        <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 800 }}>{title}</Typography>
        <Typography sx={{ mb: 3.5, color: 'text.secondary' }}>{description}</Typography>
        <Button component={RouterLink} to="/" startIcon={<ArrowBackRounded />} variant="outlined">
          Back to home
        </Button>
      </Paper>
    </Container>
  )
}
