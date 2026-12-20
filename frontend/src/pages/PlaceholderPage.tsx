import { Box, Button, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router-dom'

export default function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Box sx={{ maxWidth: 520, mx: 'auto', px: 3, py: { xs: 8, md: 14 } }}>
      <Typography component="h1" variant="h1">{title}</Typography>
      <Typography color="text.secondary" sx={{ mt: 1.5, mb: 3 }}>{description}</Typography>
      <Button component={RouterLink} to="/" variant="outlined">Back to the start</Button>
    </Box>
  )
}
