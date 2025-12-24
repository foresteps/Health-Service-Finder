# Medical Centers Finder App

## Purpose
This Next.js application helps users find nearby health services (hospitals, clinics, pharmacies, labs, and more) within a configurable radius of their current location or a manually entered address.

## Goals
- Provide quick access to nearby healthcare services
- Display locations on an interactive map
- Show detailed addresses and contact information when available

## Key Features
- Geolocation-based search using browser's navigator API
- Manual address input with geocoding via Nominatim API
- Configurable search radius (1-50 km)
- Integration with OpenStreetMap's Overpass API for querying health services (nodes/ways/relations)
- Interactive map display using Leaflet
- Responsive design with Tailwind CSS
- Displays list of health services with addresses and contact info (when available)
- Map markers with popups showing facility details
- Clickable result cards with detailed slide-up modal
- Comprehensive facility information display

## Architecture Decisions
- Uses Next.js 15 with App Router for modern React development
- Client-side components for geolocation and map interaction
- Overpass API chosen for free, no-API-key-required access to OSM data
- Leaflet for mapping due to its lightweight nature and open-source license

## Tech Stack
- Next.js 15
- React 19
- TypeScript
- Tailwind CSS v4
- Leaflet & React-Leaflet for maps
- Overpass API for healthcare data
- Nominatim API for geocoding

## Performance Optimizations
- Result limiting to prevent API timeouts (scales with search radius)
- Increased API timeout to 60 seconds for complex queries
- Better error handling for network issues and API limits
- Responsive result display with loading states
- Stable callbacks to prevent unwanted re-fetching

## Design
- Medical green (#00ACB1) as primary brand color
- Modern card-based layout with shadows and rounded corners
- Responsive grid for results display
- Hero section with call-to-action
- Loading states with spinners and icons
- Error states with clear messaging

## Project Structure
- `src/app/` - Next.js app router pages
- `src/components/` - Reusable React components
- `public/` - Static assets

## Conventions
- Server Components by default, "use client" only when necessary
- Components stored in `src/components/`
- Tailwind for styling with utility-first approach
