# Krondle — SaaS Appointment and Business Analytics Platform

## Overview

Krondle is an MVP for a SaaS platform designed to help local service-based businesses manage appointments, staff, services, availability and customer communication.

The platform is aimed at businesses such as barbershops, beauty salons, clinics and other appointment-based services.

At this stage, the main goal is to build a functional MVP that allows businesses to manage their daily operations through an admin panel and receive appointment requests through WhatsApp automation.

## Project Objective

The objective of this project is to create a practical and scalable appointment management system that allows businesses to:

- Manage services and staff members
- Define business hours and availability
- View, create and manage appointments in a calendar
- Receive appointment requests through WhatsApp
- Automatically validate and create valid appointments
- Centralize operational information in a single platform

This repository represents the first functional and potentially sellable version of the product, with a strong focus on stability, essential features and adaptability to real customer feedback.

## System Architecture

Krondle follows a classic architecture based on:

- Frontend application
- Backend API
- Database
- External integrations

The system is divided into two main components:

### Backend

The backend is built with **FastAPI** and is responsible for:

- Business logic
- API endpoints
- Appointment validation
- Availability rules
- Database communication
- Integration with external services such as WhatsApp Cloud API and OpenAI API

### Frontend

The frontend is built with **Next.js** and provides the administrative interface used by the business.

It allows users to manage services, staff, business hours, availability exceptions and appointments through a centralized dashboard.

## General System Flow

The admin flow works as follows:

```text
Admin User → Frontend → Backend API → Supabase Database → Backend API → Frontend
```

The WhatsApp booking flow works as follows:

```text
Customer → WhatsApp → Meta Cloud API Webhook → Backend → OpenAI API → Supabase → WhatsApp Response
```

In this flow:

1. The customer sends a message through WhatsApp.
2. The Meta Cloud API forwards the webhook to the backend.
3. The backend interprets the message and identifies the customer’s intent.
4. The system checks service and staff availability.
5. If the request is valid, the appointment is created automatically.
6. The customer receives a confirmation message through WhatsApp.

## Repository Structure

The project is organized as a small monorepo:

```text
krondle-saas-platform/
│
├── backend/
│   └── FastAPI backend, business logic and external integrations
│
├── frontend/
│   └── Next.js admin panel used by the business
│
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

Each main component can include its own README with more specific technical details:

- `backend/README.md`
- `frontend/README.md`

## Main System Workflows

### 1. Admin Panel Management

This flow is used by the business through the administrative dashboard.

The admin user can:

- Create and manage services
- Add and manage staff members
- Configure business hours
- Define availability exceptions
- View appointments in a weekly calendar
- Create and manage appointments

The flow is:

```text
Frontend → Backend API → Supabase → Backend API → Frontend
```

The backend validates each request, applies business rules and stores the information in the database.

### 2. WhatsApp Appointment Booking

This flow is used by final customers.

The customer can request an appointment through WhatsApp. The backend receives the message, interprets the intent, checks availability and creates the appointment if possible.

The flow includes:

- Receiving the customer message
- Processing the webhook
- Interpreting the message intent
- Checking availability
- Creating the appointment
- Sending a confirmation response

## Tech Stack

### Frontend

- Next.js
- React
- TypeScript
- pnpm
- Supabase Auth

### Backend

- FastAPI
- Python
- Supabase
- OpenAI API
- WhatsApp Cloud API

### Infrastructure

- Vercel for frontend deployment
- Render for backend deployment
- Supabase for database and authentication

## Current MVP Status

### Implemented Features

- Admin panel
- Service management
- Staff management
- Business hours configuration
- Availability exceptions
- Weekly calendar view
- Appointment creation and management
- Supabase authentication
- Frontend deployment
- Backend deployment

### Features in Progress

- Full WhatsApp conversation automation
- Multi-business support
- Improved admin user experience
- Advanced business analytics module
- More robust appointment validation rules

## Development Workflow

The `main` branch represents the stable version of the project.

Development rules:

- No direct push to `main`
- Changes should be introduced through Pull Requests
- Each new feature should be developed in its own branch
- The stable version should always remain functional

## Project Priorities

At this MVP stage, the main priorities are:

- Stability
- Core functionality
- Clean architecture
- Usability for real businesses
- Fast adaptation to customer feedback

## What I Learned

Through this project, I developed practical experience in:

- Full-stack development
- API design
- SaaS product structure
- Database integration
- Authentication management
- External API integrations
- Appointment scheduling logic
- Business process automation
- Product-oriented development

## Future Improvements

Planned improvements include:

- Complete WhatsApp booking automation
- AI-assisted customer interaction
- Multi-business architecture
- Advanced business analytics dashboards
- Subscription and billing module
- More detailed staff performance analysis
- Mobile-first interface improvements