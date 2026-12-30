import { eventText } from './eventText'
import { siteText } from './siteText'

const translations = {
  en: {
    common: {
      appName: 'AEM',
      auth: 'Auth',
      students: 'Students',
      organizer: 'Organizer',
      events: 'Events',
      myEvents: 'My Events',
      adminPanel: 'Admin Panel',
      users: 'Users',
      search: 'Search',
      status: 'Status',
      activity: 'Activity',
      email: 'Email',
      password: 'Password',
      fullName: 'Full Name',
      show: 'Show',
      hide: 'Hide',
      cancel: 'Cancel',
      close: 'Close',
      saveChanges: 'Save Changes',
      saving: 'Saving...',
      signOut: 'Sign Out',
      signingOut: 'Signing out...',
      loadingProfileTitle: 'Loading profile...',
      loadingProfileDescription: 'Checking your account session.',
      skipToContent: 'Skip to main content',
      loadingAccessTitle: 'Checking access...',
      loadingAccessDescription: 'Verifying permissions for this page.',
      noEmail: 'No email available',
      role: 'Role',
      createdEvents: 'Created Events',
      joinedEvents: 'Joined Events',
      memberSince: 'Member Since',
      date: 'Date',
      startTime: 'Start Time',
      endTime: 'End Time',
      location: 'Location',
      category: 'Category',
      theme: 'Theme',
      language: 'Interface Language',
      notifications: 'Email Notifications',
      profileImageUrl: 'Profile Image URL',
      removePhoto: 'Remove Photo',
      retry: 'Retry',
      defaultStudent: 'User',
      unknownOrganizer: 'Unknown organizer',
      general: 'General',
      tbd: 'TBD',
    },
    header: {
      brandEyebrow: 'Ajou Event Manager',
      searchLabel: 'Search events',
      searchPlaceholder: 'Search events...',
      pendingAdminBadge: '{count} pending events',
      profile: 'Profile',
      notifications: 'Notifications',
      notificationsSubtitle: 'Recent updates and reminder messages.',
      notificationsLoading: 'Loading notifications...',
      notificationsEmpty: 'No notifications yet.',
      markAllRead: 'Mark all read',
    },
    auth: {
      heroEyebrow: 'Ajou Event Manager',
      heroTitle: 'One place for student events, organizers, and campus activity.',
      heroDescription:
        'AEM helps your university community discover events faster and manage them with less friction.',
      discoverTitle: 'Discover',
      discoverDescription: 'Browse upcoming university events in a clean, centralized space.',
      manageTitle: 'Manage',
      manageDescription: 'Create, edit, and organize events with a simple dashboard workflow.',
      participateTitle: 'Participate',
      participateDescription: 'Keep sign-in and event activity tied to each user account.',
      signinEyebrow: 'Welcome Back',
      signinTitle: 'Sign in to your AEM account',
      signinHelper: 'Access university events, your activity, and organizer tools from one place.',
      signinSubmit: 'Sign In',
      signinSubmitting: 'Signing In...',
      signinFooterPrompt: "Don't have an account?",
      signinFooterAction: 'Create one',
      signupEyebrow: 'Create Account',
      signupTitle: 'Join AEM and get started',
      signupHelper: 'Use your university email to discover events, participate, or manage your own.',
      signupSubmit: 'Create Account',
      signupSubmitting: 'Creating Account...',
      signupFooterPrompt: 'Already have an account?',
      signupFooterAction: 'Sign in',
      assistSecure: 'Secure access',
      assistFast: 'Quick sign-up',
      assistPersonal: 'Your own profile',
      passwordPlaceholder: 'Enter your password',
      passwordCreatePlaceholder: 'Create a secure password',
      confirmPasswordLabel: 'Confirm Password',
      confirmPasswordPlaceholder: 'Repeat your password',
      confirmPasswordHint: 'Repeat the same password to avoid typos.',
      passwordMatch: 'Passwords match.',
      passwordMismatch: 'Passwords do not match.',
      passwordTooShort: 'Password must be at least 8 characters long.',
      fullNameRequired: 'Please enter your full name.',
      passwordRuleLength: 'At least 8 characters',
      passwordRuleLetter: 'Contains letters',
      passwordRuleNumber: 'Contains a number',
      passwordStrengthWeak: 'Weak password',
      passwordStrengthGood: 'Good password',
      passwordStrengthStrong: 'Strong password',
      fullNamePlaceholder: 'Your full name',
      emailPlaceholder: 'your.name@ajou.uz',
      universityEmailHint: 'Use your university email ({domains}).',
      universityEmailRequired: 'Please sign up with your university email ({domains}).',
      authModeLabel: 'Authentication mode',
      accountCreated: 'Account created successfully. Sign in to continue.',
      welcomeBack: 'Welcome back, {name}. Redirecting...',
      googleButton: 'Continue with Google',
      googleDivider: 'Or continue with Google',
      googleLoading: 'Preparing Google sign-in...',
      googleFallback: 'Use email sign-in if Google is unavailable in this environment.',
      googleUnavailable: 'Google sign-in is not available right now. Please try again later.',
    },
    students: {
      welcome: 'Welcome, {name}',
      title: 'Upcoming Events',
      subtitle: 'Discover and join exciting events happening at your university',
      summary: {
        approved: 'Approved Events',
        joined: 'Joined Events',
        upcoming: 'Upcoming Soon',
        categories: 'Categories',
      },
      emptyTitle: 'No events found',
      emptyDescription: 'Try another keyword in the search bar.',
      emptyNoEventsTitle: 'No published events yet',
      emptyNoEventsDescription:
        'Check back soon — new events will appear here when organizers publish them.',
      emptyFilterTitle: 'No matching events',
      emptyFilterDescription: 'Try a different search or clear the search bar to see all events.',
      clearSearch: 'Clear search',
      recommendationsTitle: 'Recommended for You',
      recommendationsLoadError: 'Could not load recommendations right now. Please try again shortly.',
      noRecommendations: 'No recommendations available yet. Explore events to get personalized suggestions!',
    },
    joinedEventsPage: {
      title: 'My Joined Events',
      subtitle: 'Track the events you are attending and manage your participation.',
      loadError: 'Could not load your joined events.',
      cancelSuccess: 'Participation cancelled successfully.',
      cancelError: 'Could not cancel participation.',
      loadingTitle: 'Loading joined events...',
      loadingDescription: 'Fetching your latest participation activity from the backend.',
      emptyTitle: 'No joined events yet',
      emptyDescription: 'Join an approved event to see it appear here.',
      cancelling: 'Cancelling...',
      cancelParticipation: 'Cancel Participation',
      joinedOn: 'Joined on {date}',
      waitlistedOn: 'Waitlisted on {date}',
      leaveWaitlist: 'Leave Waitlist',
      filters: {
        all: 'All',
        upcoming: 'Upcoming',
        inProgress: 'In Progress',
        finished: 'Finished',
      },
      summary: {
        total: 'Joined Events',
        upcoming: 'Upcoming',
        inProgress: 'In Progress',
        finished: 'Finished',
      },
    },
    organizerPage: {
      eyebrow: 'Organizer workspace',
      title: 'My Events',
      subtitle: "Manage and view the events you've created",
      createEvent: 'Create Event',
      reviewSummary: 'Track which events are still waiting for approval and which are already public.',
      summary: {
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
        upcoming: 'Upcoming',
        inProgress: 'In Progress',
        finished: 'Finished',
      },
      createdSuccess: 'Event created successfully.',
      updatedSuccess: 'Event updated successfully.',
      deletedSuccess: 'Event deleted successfully.',
      createError: 'Could not create the event.',
      updateError: 'Could not update the event.',
      deleteError: 'Could not delete the event.',
      noEventsTitle: 'You have no events yet',
      noEventsDescription: 'Create your first event to start managing it here',
      noResultsTitle: 'No events found',
      noResultsDescription: 'Try another keyword in the search bar.',
      deleteEyebrow: 'Delete event',
      deleteTitle: 'Are you sure you want to delete this event?',
      deleteDescription:
        '{title} will be removed from My Events, the students page, and the details page.',
      deleting: 'Deleting...',
      delete: 'Delete',
      statusSummary: {
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
      },
      statuses: {
        pending: 'Pending',
        approved: 'Approved',
        rejected: 'Rejected',
      },
      statusMessages: {
        pending: 'Waiting for admin review. This event is hidden from students until approval.',
        approved: 'Visible to students on the main events page.',
        rejected: 'Rejected by admin. Edit the event and submit an improved version if needed.',
      },
    },
    adminPage: {
      eyebrow: 'Platform control',
      title: 'Admin Dashboard',
      subtitle: 'Review pending event submissions and manage platform visibility, {name}.',
      manageUsers: 'Manage Users',
      sendReminders: 'Send Reminders',
      sendingReminders: 'Sending...',
      remindersSuccess: 'Reminders sent: {count}.',
      remindersError: 'Could not send reminders.',
      loadError: 'Could not load the admin dashboard.',
      approveSuccess: 'Event approved successfully.',
      rejectSuccess: 'Event rejected successfully.',
      moderationError: 'Could not update the moderation status.',
      moderationEyebrow: 'Moderation queue',
      moderationTitle: 'Review submitted events',
      pendingAlert: '{count} pending now',
      searchPlaceholder: 'Search events, organizer, or location...',
      recentEventsTitle: 'Latest created events',
      recentUsersTitle: 'Newest users',
      recentActivityTitle: 'Recent joins',
      noRecentEvents: 'No recent events yet.',
      noRecentUsers: 'No recent users yet.',
      noRecentActivity: 'No recent participations yet.',
      loadingTitle: 'Loading admin data...',
      loadingDescription: 'Fetching the latest dashboard stats and moderation queue.',
      emptyTitle: 'No events match this filter',
      emptyDescription: 'Try another moderation filter or check back later.',
      approve: 'Approve',
      reject: 'Reject',
      delete: 'Delete',
      deleteSelected: 'Delete selected ({count})',
      deleting: 'Deleting...',
      deleteSuccess: 'Event deleted successfully.',
      deleteSelectedSuccess: '{count} events deleted successfully.',
      deleteError: 'Could not delete the event.',
      deleteSelectedError: 'Could not delete selected events.',
      deleteConfirm: 'Are you sure you want to delete this event? This action cannot be undone.',
      deleteSelectedConfirm: 'Delete {count} selected events? This cannot be undone.',
      selectAll: 'Select all',
      selectEvent: 'Select event',
      moderating: 'Updating...',
      filters: {
        pending: 'Pending',
        approved: 'Approved',
        rejected: 'Rejected',
        all: 'All',
      },
      statuses: {
        pending: 'Pending',
        approved: 'Approved',
        rejected: 'Rejected',
      },
      breakdownUpcoming: 'Upcoming',
      breakdownInProgress: 'In progress',
      breakdownFinished: 'Finished',
      breakdownTitle: 'Event status breakdown',
      breakdownApproved: 'Approved',
      breakdownPending: 'Pending',
      breakdownRejected: 'Rejected',
      snapshotEyebrow: 'Platform snapshot',
      snapshotTitle: 'Live admin overview',
      snapshotUsersNote: 'registered',
      snapshotEventsNote: 'all time',
      snapshotApprovedNote: '{rate}% of events',
      snapshotAttendedNote: 'check-ins',
      snapshotWaitlistedNote: 'in queue',
      snapshotNoShowsNote: '{rate}% miss rate',
      lifecycleTitle: 'Event lifecycle',
      lifecycleActive: 'Active',
      lifecycleFinished: 'Finished',
      lifecycleInProgress: 'In progress',
      funnelTitle: 'Participation funnel',
      funnelJoined: 'Joined',
      funnelAttended: 'Attended',
      funnelNoShow: 'No-show',
      funnelWaitlist: 'Waitlist',
      timelineTitle: 'Recent activity timeline — last 7 days',
      timelineJoins: 'New joins',
      timelineCheckIns: 'Check-ins',
      attendanceRateTitle: 'Attendance rate',
      attendanceRateSubtitle: 'of closed-event participants attended',
      approvalRateLabel: 'Approval rate',
      completionRateLabel: 'Completion rate',
      activeEventsLabel: 'Active events',
      stats: {
        users: 'Users',
        events: 'Events',
        pending: 'Pending',
        approved: 'Approved',
        rejected: 'Rejected',
        inProgress: 'In Progress',
        finished: 'Finished',
        waitlisted: 'Waitlisted',
        attended: 'Attended',
        noShows: 'No-shows',
      },
      broadcast: {
        sectionEyebrow: 'Messaging',
        sectionTitle: 'Broadcast announcements',
        sectionSubtitle:
          'Send email and in-app notifications to targeted users. Line breaks are preserved; HTML is stripped for safety.',
        subjectLabel: 'Subject',
        bodyLabel: 'Message',
        bodyHint: 'Plain text. Targeted users receive an in-app notification and an email when they have email alerts on.',
        recipientLabel: 'Recipients',
        recipientAll: 'All active users',
        recipientStudents: 'Students only',
        recipientOrganizers: 'Organizers only',
        recipientAdmins: 'Admins only',
        priorityLabel: 'Priority',
        priorityNormal: 'Normal',
        priorityHigh: 'High (adds [Important] to email subject)',
        templateLabel: 'Quick template',
        templateNone: 'None (blank)',
        templateMaintenance: 'Planned maintenance',
        templateWelcome: 'Welcome message',
        scheduleLabel: 'Send later (optional)',
        scheduleHint: 'Leave empty to send immediately. Scheduled sends require the server job process_scheduled_broadcasts.',
        submitSend: 'Send now',
        submitSchedule: 'Schedule',
        sending: 'Sending…',
        sentSuccess: 'Broadcast queued successfully.',
        loadError: 'Could not load broadcast history.',
        sendError: 'Could not send this broadcast.',
        sendFailed: 'Broadcast was created but failed to deliver. Check the error logs.',
        rateLimited: 'Please wait about a minute between sends.',
        historyTitle: 'Recent broadcasts',
        historyEmpty: 'No broadcasts yet.',
        statusScheduled: 'Scheduled',
        statusSent: 'Sent',
        statusDraft: 'Draft',
        statusFailed: 'Failed',
        viewAnalytics: 'View analytics',
        analyticsTitle: 'Delivery analytics',
        analyticsDeliveries: 'In-app deliveries',
        analyticsEmails: 'Emails sent',
        analyticsReads: 'Read in app',
        analyticsHint: 'Read counts update when users open notifications from the bell menu.',
        readRate: 'Read rate (approx.)',
        selectBroadcast: 'Select a broadcast from the list to see analytics.',
        subjectBodyRequired: 'Please enter both a subject and a message.',
        scheduleRequired: 'Pick a date and time to schedule a broadcast.',
      },
    },
    adminUsersPage: {
      eyebrow: 'User management',
      title: 'Admin Users',
      subtitle: 'Review accounts, assign roles, and control platform access.',
      ownerMode: 'You are signed in as the owner account. Only you can grant or remove admin access.',
      ownerOnlyHint: 'Only the owner account can grant or remove admin access.',
      backToDashboard: 'Back to Dashboard',
      searchPlaceholder: 'Search by name or email...',
      loadError: 'Could not load the users list.',
      updateError: 'Could not update this user.',
      roleUpdated: 'User role updated successfully.',
      statusUpdated: 'User access updated successfully.',
      loadingTitle: 'Loading users...',
      loadingDescription: 'Fetching the latest admin user data.',
      emptyTitle: 'No users match this filter',
      emptyDescription: 'Try another role filter or create a new account first.',
      roleLabel: 'Role',
      activityLabel: 'Access',
      memberSince: 'Member Since',
      lastActive: 'Last Active',
      neverSeen: 'Never seen',
      createdEvents: 'Created Events',
      joinedEvents: 'Joined Events',
      updateRole: 'Set as {role}',
      activate: 'Activate',
      deactivate: 'Deactivate',
      updating: 'Updating...',
      roleFilters: {
        all: 'All users',
        admin: 'Admins',
        student: 'Users',
      },
      activityFilters: {
        all: 'All access',
        active: 'Active',
        inactive: 'Inactive',
      },
      roles: {
        admin: 'Admin',
        student: 'User',
      },
      owner: 'Owner',
      ownerAccount: 'Owner Account',
      promoteAdmin: 'Promote to Admin',
      removeAdmin: 'Remove Admin Access',
      activity: {
        active: 'Active',
        inactive: 'Inactive',
      },
      presence: {
        online: 'Online now',
        offline: 'Offline',
      },
    },
    profile: {
      accountOverview: 'Account overview',
      personalInfo: 'Personal Info',
      profileSettings: 'Profile settings',
      whatYouCanDo: 'What you can do here',
      profileUpdated: 'Profile updated successfully.',
      photoUploaded: 'Photo uploaded. Click Save Changes to update your profile.',
      uploadPhotoError: 'Could not upload the profile photo.',
      updateProfileError: 'Could not update the profile.',
      aboutNote:
        'Your photo is visible to other students on events you join or create.',
      itemName: 'Update your full name',
      itemPhoto: 'Add a profile photo from your phone or computer',
      itemTheme: 'Switch between light and dark mode',
      itemLanguage: 'Choose your preferred interface language',
      itemNotifications: 'Control whether notifications are enabled',
      photoHintConfigured:
        'JPG, PNG or WEBP, up to 5 MB. Click Save Changes after uploading.',
      photoHintFallback:
        'Photo upload is temporarily unavailable. You can paste an image link instead.',
      uploadFromDevice: 'Upload from Device',
      uploading: 'Uploading...',
      light: 'Light',
      dark: 'Dark',
      english: 'English',
      russian: 'Russian',
      uzbek: 'Uzbek',
    },
    onboarding: {
      eyebrow: 'Quick Tour',
      stepCounter: 'Step {current} of {total}',
      tryLabel: 'Try this',
      skip: 'Skip tour',
      back: 'Back',
      next: 'Next',
      finish: 'Finish',
      student: {
        steps: {
          overview: {
            title: 'This is your event feed',
            description:
              'Start here to discover approved university events, open details, and join the ones you want to attend.',
            instruction: 'Scroll this page and open any event card to see full details.',
          },
          search: {
            title: 'Find events faster',
            description:
              'Use search to filter by title, location, or category when you want something specific.',
            instruction: 'Type a keyword or event category into this search bar.',
          },
          catalog: {
            title: 'Browse live event cards',
            description:
              'Each card opens full event details where you can like the event, join it, or see capacity and waitlist status.',
            instruction: 'Click this event card to open the full event page.',
          },
          joined: {
            title: 'Track your joined events',
            description:
              'Open My Joined Events to review your registrations, leave a waitlist, and access your personal QR check-in pass.',
            instruction: 'Review your registered events here and manage your participation.',
          },
          organizer: {
            title: 'Create and run your own events',
            description:
              'My Events is your organizer workspace for creating events, editing them, and later managing participants, waitlists, and check-in.',
            instruction: 'Use this button to create a new event as an organizer.',
          },
        },
      },
      admin: {
        steps: {
          overview: {
            title: 'Platform Dashboard',
            description:
              'Quickly see users, events, pending approvals, and attendance metrics. Use this dashboard as your central operation hub every time you log in.',
            instruction: 'Look at the stat cards below to understand current platform activity.',
          },
          stats: {
            title: 'Monitor Key Metrics',
            description:
              'The 10 cards show total users, events, pending reviews, attendance, and no-show rates. Check the pending count first—that\'s your main action item.',
            instruction: 'Scan across these cards to spot what needs your attention.',
          },
          users: {
            title: 'Manage Admin Team',
            description:
              'Switch user roles, activate/deactivate accounts, and control who has admin access to this panel.',
            instruction: 'Click Manage Users to adjust permissions.',
          },
          moderation: {
            title: 'Review Event Submissions',
            description:
              'New events appear here as Pending. Review titles, descriptions, and details, then Approve to publish or Reject to hide.',
            instruction: 'Use the filter tabs and search to find submissions to review.',
          },
        },
      },
    },
    eventDetails: {
      backToEvents: 'Back to Events',
      loadingTitle: 'Loading event...',
      loadingDescription: 'Fetching the latest event details from the backend.',
      notFoundTitle: 'Event not found',
      notFoundDescription: 'The event you are trying to open does not exist.',
      errorTitle: 'Could not load event',
      participate: 'Participate',
      joining: 'Joining...',
      joined: 'Joined',
      likeAction: 'Like',
      likedAction: 'Liked',
      updatingLike: 'Saving...',
      likesCount: '{count} likes',
      creatorNote: 'You created this event.',
      pendingJoinNote: 'Participation opens after this event is approved.',
      signInToJoin: 'Sign in to join this event.',
      joinError: 'Could not join this event.',
      likeError: 'Could not update your like.',
      cancelParticipation: 'Cancel Participation',
      cancellingParticipation: 'Cancelling...',
      cancelled: 'Participation cancelled.',
      cancelError: 'Could not cancel this participation.',
      participantsTitle: 'Participants',
      participantsSubtitle: 'People registered for this event.',
      loadingParticipants: 'Loading participants...',
      checkIn: 'Check in',
      checkingIn: 'Checking in...',
      checkedIn: 'Checked in',
      waitlisted: 'Waitlisted',
      waitlistedNote: 'You are currently on the waitlist for this event.',
      waitlistPositionInfo: 'Your waitlist position: #{count}',
      openScanner: 'Open Scanner',
      checkInPassTitle: 'My Check-in Pass',
      checkInPassDescription: 'Show this QR code to the organizer at the event entrance.',
      checkInPassCheckedIn: 'Your attendance has already been recorded for this event.',
      checkInPassLoading: 'Loading your check-in pass...',
      checkInPassError: 'Could not load your check-in pass.',
      checkInPassCopy: 'Copy Link',
      checkInPassCopied: 'Link Copied',
      checkInPassCopyError: 'Copy Failed',
      checkInPassHint: 'If scanning fails, the organizer can use the copied link or token manually.',
      checkInPassQrLabel: 'Personal event check-in QR code',
      checkInPassQrError: 'The QR code preview could not be generated, but the check-in link is still available.',
      checkInSuccess: 'Participant checked in successfully.',
      checkInError: 'Could not check in participant.',
      participantsLoadError: 'Could not load the participant list.',
      noParticipants: 'No participants yet.',
      joinedInfo: '{count} students joined',
      capacityInfo: 'Capacity: {count}',
      waitlistInfo: '{count} waitlisted',
      checkedInInfo: '{count} attended',
      noShowInfo: '{count} no-show',
    },
    eventCard: {
      yourEvent: 'Your Event',
      joined: 'Joined',
      likesCount: '{count} likes',
      edit: 'Edit',
      view: 'View',
      delete: 'Delete',
    },
    eventForm: {
      newEvent: 'New event',
      existingEvent: 'Existing event',
      createTitle: 'Create Event',
      editTitle: 'Edit Event',
      createSubmit: 'Create Event',
      editSubmit: 'Save Changes',
      cancelEdit: 'Cancel edit',
      close: 'Close',
      title: 'Event Title',
      description: 'Description',
      date: 'Date',
      startTime: 'Start Time',
      endTime: 'End Time',
      location: 'Location',
      imageUrl: 'Image URL',
      uploadImage: 'Upload Image',
      removeImage: 'Remove Image',
      imageHelperConfigured:
        'Paste a direct image URL, upload from your device, or leave this empty to use the default event image.',
      imageHelperFallback:
        'Use a direct image URL, or leave this empty to use the default event image.',
      defaultPreview: 'Default event image preview',
      currentPreview: 'Current event image preview',
      category: 'Category',
      capacity: 'Capacity',
      capacityPlaceholder: 'Enter maximum attendees (optional)',
      optionalCategory: 'Optional category',
      selectCategory: 'Select or type category...',
      categoryComboboxLabel: 'Category',
      categoryListLabel: 'Matching categories',
      toggleCategoryList: 'Show or hide category list',
      noCategoriesFound: 'No categories found',
      useGeneralCategory: 'Use General category',
      enterTitle: 'Enter event title',
      describeEvent: 'Describe the event',
      enterLocation: 'Enter location',
      optionalImageUrl: 'Optional image URL',
      saving: 'Saving...',
      uploading: 'Uploading...',
      errors: {
        title: 'Event title is required.',
        description: 'Description is required.',
        date: 'Date is required.',
        startTime: 'Start time is required.',
        endTime: 'End time is required.',
        timeFormat: 'Time must be in HH:MM format (e.g., 18:30).',
        location: 'Location is required.',
        capacity: 'Capacity must be a whole number of at least 1.',
        endTimeOrder: 'End time must be later than start time.',
        uploadImage: 'Could not upload the event image.',
        category: 'Category is required.',
      },
    },
    checkInScan: {
      eyebrow: 'QR Check-in',
      title: 'Scan Attendee QR Codes',
      subtitle: 'Use the camera or paste a QR link/token to check people into {title}.',
      loadError: 'Could not load this event.',
      loadingTitle: 'Loading scanner...',
      loadingDescription: 'Fetching the event details and preparing the check-in tools.',
      notFoundTitle: 'Event not found',
      notFoundDescription: 'This event could not be opened for QR check-in.',
      errorTitle: 'Could not open the scanner',
      forbiddenTitle: 'Check-in access required',
      forbiddenDescription: 'Only this event organizer or an admin can scan attendee QR codes.',
      backToEvent: 'Back to Event',
      backToEvents: 'Back to Events',
      cameraTitle: 'Camera Scanner',
      cameraDescription: 'Point the camera at an attendee QR code to open the check-in result page.',
      startScanner: 'Start Scanner',
      stopScanner: 'Stop Scanner',
      cameraPlaceholderTitle: 'Camera ready',
      cameraPlaceholderDescription: 'Start the scanner when you are ready to check attendees in.',
      cameraHint: 'Some browsers do not support direct QR detection. The manual field remains available as a fallback.',
      scanningHint: 'Hold the attendee QR code steady inside the camera frame.',
      cameraUnsupported: 'This browser does not support direct QR scanning. Use the manual field below instead.',
      cameraError: 'Could not access the camera. Check permissions or use the manual field below.',
      invalidQr: 'This QR code could not be recognized as a valid check-in pass.',
      manualTitle: 'Manual Check-in',
      manualDescription: 'Paste the QR link or raw token if camera scanning is unavailable.',
      manualLabel: 'QR link or token',
      manualPlaceholder: 'Paste the attendee QR URL or token here...',
      manualSubmit: 'Verify Check-in',
      manualError: 'Paste a valid check-in link or token first.',
    },
    checkInResult: {
      eyebrow: 'QR Check-in',
      title: 'Check-in Result',
      subtitle: 'This screen confirms whether the scanned attendee was checked in successfully.',
      backToScanner: 'Back to Scanner',
      loadingTitle: 'Checking in attendee...',
      loadingDescription: 'Validating the QR token and recording attendance.',
      missingTitle: 'Missing check-in token',
      missingDescription: 'Open this page from the scanner or paste a valid QR link/token first.',
      errorBadge: 'Check-in Failed',
      errorTitle: 'Could not complete this check-in',
      errorDescription: 'The QR token could not be validated.',
      successBadge: 'Checked In',
      successTitle: 'Attendee Checked In',
      metaEvent: 'Event',
      metaStatus: 'Status',
      metaTime: 'Recorded At',
    },
  },
  ru: {
    common: {
      appName: 'AEM',
      auth: 'Авторизация',
      students: 'Студенты',
      organizer: 'Организатор',
      events: 'События',
      myEvents: 'Мои события',
      email: 'Email',
      password: 'Пароль',
      fullName: 'Полное имя',
      show: 'Показать',
      hide: 'Скрыть',
      cancel: 'Отмена',
      close: 'Закрыть',
      saveChanges: 'Сохранить изменения',
      saving: 'Сохранение...',
      signOut: 'Выйти',
      signingOut: 'Выход...',
      loadingProfileTitle: 'Загрузка профиля...',
      loadingProfileDescription: 'Проверяем вашу сессию аккаунта.',
      skipToContent: 'Перейти к основному содержимому',
      loadingAccessTitle: 'Проверка доступа...',
      loadingAccessDescription: 'Проверяем права для этой страницы.',
      noEmail: 'Email недоступен',
      role: 'Роль',
      createdEvents: 'Создано событий',
      joinedEvents: 'Участий',
      memberSince: 'С нами с',
      date: 'Дата',
      startTime: 'Время начала',
      endTime: 'Время окончания',
      location: 'Локация',
      category: 'Категория',
      theme: 'Тема',
      language: 'Язык интерфейса',
      notifications: 'Email-уведомления',
      profileImageUrl: 'Ссылка на фото профиля',
      removePhoto: 'Удалить фото',
      defaultStudent: 'Студент',
      unknownOrganizer: 'Неизвестный организатор',
      general: 'Общее',
      tbd: 'Будет уточнено',
    },
    header: {
      brandEyebrow: 'Менеджер событий Ajou',
      searchLabel: 'Поиск событий',
      searchPlaceholder: 'Поиск событий...',
      profile: 'Профиль',
    },
    auth: {
      heroEyebrow: 'Ajou Event Manager',
      heroTitle: 'Единое место для студенческих событий, организаторов и кампусной активности.',
      heroDescription:
        'AEM помогает университетскому сообществу быстрее находить события и управлять ими с меньшими усилиями.',
      discoverTitle: 'Находить',
      discoverDescription: 'Смотрите ближайшие университетские события в одном понятном пространстве.',
      manageTitle: 'Управлять',
      manageDescription: 'Создавайте, редактируйте и организуйте события через простой дашборд.',
      participateTitle: 'Участвовать',
      participateDescription: 'Привяжите вход и активность на событиях к каждому аккаунту пользователя.',
      signinEyebrow: 'С возвращением',
      signinTitle: 'Вход в AEM',
      signinHelper: 'Доступ к событиям, активности и инструментам организатора.',
      signinSubmit: 'Войти',
      signinSubmitting: 'Вход...',
      signinFooterPrompt: 'Нет аккаунта?',
      signinFooterAction: 'Создать',
      signupEyebrow: 'Создание аккаунта',
      signupTitle: 'Создайте аккаунт AEM',
      signupHelper: 'Используйте университетский email, чтобы находить события и участвовать в них.',
      signupSubmit: 'Создать аккаунт',
      signupSubmitting: 'Создание аккаунта...',
      signupFooterPrompt: 'Уже есть аккаунт?',
      signupFooterAction: 'Войти',
      assistSecure: 'Безопасный вход',
      assistFast: 'Быстрая регистрация',
      assistPersonal: 'Личный профиль',
      passwordPlaceholder: 'Введите пароль',
      passwordCreatePlaceholder: 'Придумайте надежный пароль',
      confirmPasswordLabel: 'Подтвердите пароль',
      confirmPasswordPlaceholder: 'Повторите пароль',
      confirmPasswordHint: 'Повторите тот же пароль, чтобы избежать ошибки.',
      passwordMatch: 'Пароли совпадают.',
      passwordMismatch: 'Пароли не совпадают.',
      passwordTooShort: 'Пароль должен содержать минимум 8 символов.',
      fullNameRequired: 'Пожалуйста, введите полное имя.',
      passwordRuleLength: 'Не менее 8 символов',
      passwordRuleLetter: 'Есть буквы',
      passwordRuleNumber: 'Есть цифра',
      passwordStrengthWeak: 'Слабый пароль',
      passwordStrengthGood: 'Хороший пароль',
      passwordStrengthStrong: 'Надежный пароль',
      fullNamePlaceholder: 'Ваше полное имя',
      emailPlaceholder: 'your.name@ajou.uz',
      universityEmailHint: 'Используйте университетскую почту ({domains}).',
      universityEmailRequired: 'Зарегистрируйтесь с университетской почтой ({domains}).',
      authModeLabel: 'Режим авторизации',
      accountCreated: 'Аккаунт успешно создан. Войдите, чтобы продолжить.',
      welcomeBack: 'С возвращением, {name}. Перенаправление...',
    },
    students: {
      welcome: 'Добро пожаловать, {name}',
      title: 'Предстоящие события',
      subtitle: 'Находите и присоединяйтесь к интересным событиям вашего университета',
      summary: {
        approved: 'Одобренных событий',
        joined: 'С участием',
        upcoming: 'Скоро',
        categories: 'Категорий',
      },
      emptyTitle: 'События не найдены',
      emptyDescription: 'Попробуйте другой запрос в строке поиска.',
      emptyNoEventsTitle: 'Пока нет опубликованных событий',
      emptyNoEventsDescription:
        'Загляните позже — здесь появятся новые события, когда организаторы их опубликуют.',
      emptyFilterTitle: 'Нет подходящих событий',
      emptyFilterDescription:
        'Попробуйте другой запрос или очистите строку поиска, чтобы увидеть все события.',
      clearSearch: 'Очистить поиск',
      recommendationsTitle: 'Рекомендовано для вас',
      noRecommendations: 'Рекомендаций пока нет. Исследуйте события, чтобы получить персональные предложения!',
    },
    organizerPage: {
      eyebrow: 'Рабочее пространство организатора',
      title: 'Мои события',
      subtitle: 'Управляйте и просматривайте созданные вами события',
      createEvent: 'Создать событие',
      createdSuccess: 'Событие успешно создано.',
      updatedSuccess: 'Событие успешно обновлено.',
      deletedSuccess: 'Событие успешно удалено.',
      createError: 'Не удалось создать событие.',
      updateError: 'Не удалось обновить событие.',
      deleteError: 'Не удалось удалить событие.',
      noEventsTitle: 'У вас пока нет событий',
      noEventsDescription: 'Создайте первое событие, чтобы управлять им здесь',
      noResultsTitle: 'События не найдены',
      noResultsDescription: 'Попробуйте другой запрос в строке поиска.',
      deleteEyebrow: 'Удаление события',
      deleteTitle: 'Вы уверены, что хотите удалить это событие?',
      deleteDescription: '{title} будет удалено из My Events, страницы студентов и страницы деталей.',
      deleting: 'Удаление...',
      delete: 'Удалить',
    },
    profile: {
      accountOverview: 'Обзор аккаунта',
      personalInfo: 'Личная информация',
      profileSettings: 'Настройки профиля',
      whatYouCanDo: 'Что можно сделать здесь',
      profileUpdated: 'Профиль успешно обновлен.',
      photoUploaded: 'Фото загружено. Нажмите «Сохранить», чтобы обновить профиль.',
      uploadPhotoError: 'Не удалось загрузить фото профиля.',
      updateProfileError: 'Не удалось обновить профиль.',
      aboutNote:
        'Ваше фото видят другие студенты в событиях, которые вы создаёте или посещаете.',
      itemName: 'Обновить полное имя',
      itemPhoto: 'Добавить фото профиля с телефона или компьютера',
      itemTheme: 'Переключать светлую и тёмную тему',
      itemLanguage: 'Выбрать язык интерфейса',
      itemNotifications: 'Управлять email-уведомлениями',
      photoHintConfigured:
        'JPG, PNG или WEBP, до 5 МБ. После загрузки нажмите «Сохранить».',
      photoHintFallback:
        'Загрузка фото временно недоступна. Можно вставить ссылку на изображение.',
      uploadFromDevice: 'Загрузить с устройства',
      uploading: 'Загрузка...',
      light: 'Светлая',
      dark: 'Тёмная',
      english: 'Английский',
      russian: 'Русский',
      uzbek: 'Узбекский',
    },
    eventDetails: {
      backToEvents: 'Назад к событиям',
      loadingTitle: 'Загрузка события...',
      loadingDescription: 'Получаем актуальные данные события с backend.',
      notFoundTitle: 'Событие не найдено',
      notFoundDescription: 'Событие, которое вы пытаетесь открыть, не существует.',
      errorTitle: 'Не удалось загрузить событие',
      participate: 'Участвовать',
      joining: 'Присоединение...',
      joined: 'Вы участвуете',
      creatorNote: 'Вы создали это событие.',
      signInToJoin: 'Войдите, чтобы участвовать в событии.',
      joinError: 'Не удалось присоединиться к событию.',
    },
    eventCard: {
      yourEvent: 'Ваше событие',
      joined: 'Участвуете',
      edit: 'Редактировать',
      view: 'Открыть',
      delete: 'Удалить',
    },
    eventForm: {
      newEvent: 'Новое событие',
      existingEvent: 'Существующее событие',
      createTitle: 'Создать событие',
      editTitle: 'Редактировать событие',
      createSubmit: 'Создать событие',
      editSubmit: 'Сохранить изменения',
      cancelEdit: 'Отменить редактирование',
      close: 'Закрыть',
      title: 'Название события',
      description: 'Описание',
      date: 'Дата',
      startTime: 'Время начала',
      endTime: 'Время окончания',
      location: 'Локация',
      imageUrl: 'Ссылка на изображение',
      uploadImage: 'Загрузить изображение',
      removeImage: 'Убрать изображение',
      imageHelperConfigured:
        'Вставьте прямую ссылку, загрузите изображение с устройства или оставьте пустым, чтобы использовать стандартную картинку события.',
      imageHelperFallback:
        'Используйте прямую ссылку на изображение или оставьте поле пустым для стандартной картинки.',
      defaultPreview: 'Предпросмотр стандартного изображения события',
      currentPreview: 'Предпросмотр текущего изображения события',
      category: 'Категория',
      optionalCategory: 'Необязательная категория',
      selectCategory: 'Выберите или введите категорию...',
      categoryComboboxLabel: 'Категория',
      categoryListLabel: 'Подходящие категории',
      toggleCategoryList: 'Показать или скрыть список категорий',
      noCategoriesFound: 'Категории не найдены',
      useGeneralCategory: 'Использовать категорию "Общее"',
      enterTitle: 'Введите название события',
      describeEvent: 'Опишите событие',
      enterLocation: 'Введите локацию',
      optionalImageUrl: 'Необязательная ссылка на изображение',
      saving: 'Сохранение...',
      uploading: 'Загрузка...',
      errors: {
        title: 'Название события обязательно.',
        description: 'Описание обязательно.',
        date: 'Дата обязательна.',
        startTime: 'Время начала обязательно.',
        endTime: 'Время окончания обязательно.',
        timeFormat: 'Время должно быть в формате ЧЧ:ММ (например, 18:30).',
        location: 'Локация обязательна.',
        endTimeOrder: 'Время окончания должно быть позже времени начала.',
        uploadImage: 'Не удалось загрузить изображение события.',
        category: 'Категория обязательна.',
      },
    },
  },
  uz: {
    common: {
      appName: 'AEM',
      auth: 'Kirish',
      students: 'Talabalar',
      organizer: 'Organizator',
      events: 'Tadbirlar',
      myEvents: 'Mening tadbirlarim',
      email: 'Email',
      password: 'Parol',
      fullName: 'To‘liq ism',
      show: 'Ko‘rsatish',
      hide: 'Yashirish',
      cancel: 'Bekor qilish',
      close: 'Yopish',
      saveChanges: 'O‘zgarishlarni saqlash',
      saving: 'Saqlanmoqda...',
      signOut: 'Chiqish',
      signingOut: 'Chiqilmoqda...',
      loadingProfileTitle: 'Profil yuklanmoqda...',
      loadingProfileDescription: 'Hisob sessiyangiz tekshirilmoqda.',
      skipToContent: 'Asosiy kontentga o‘tish',
      loadingAccessTitle: 'Kirish tekshirilmoqda...',
      loadingAccessDescription: 'Ushbu sahifa uchun ruxsatlar tekshirilmoqda.',
      noEmail: 'Email mavjud emas',
      role: 'Rol',
      createdEvents: 'Yaratilgan tadbirlar',
      joinedEvents: 'Qo‘shilgan tadbirlar',
      memberSince: 'A’zo bo‘lgan sana',
      date: 'Sana',
      startTime: 'Boshlanish vaqti',
      endTime: 'Tugash vaqti',
      location: 'Joylashuv',
      category: 'Kategoriya',
      theme: 'Mavzu',
      language: 'Interfeys tili',
      notifications: 'Email bildirishnomalari',
      profileImageUrl: 'Profil rasmi havolasi',
      removePhoto: 'Rasmni olib tashlash',
      defaultStudent: 'Talaba',
      unknownOrganizer: 'Noma’lum organizator',
      general: 'Umumiy',
      tbd: 'Keyin aniqlanadi',
    },
    header: {
      brandEyebrow: 'Ajou Event Manager',
      searchLabel: 'Tadbirlarni qidirish',
      searchPlaceholder: 'Tadbirlarni qidirish...',
      profile: 'Profil',
    },
    auth: {
      heroEyebrow: 'Ajou Event Manager',
      heroTitle: 'Talabalar tadbirlari, organizatorlar va kampus faolligi uchun bitta joy.',
      heroDescription:
        'AEM universitet hamjamiyatiga tadbirlarni tezroq topish va ularni osonroq boshqarishga yordam beradi.',
      discoverTitle: 'Topish',
      discoverDescription: 'Yaqinlashib kelayotgan universitet tadbirlarini bitta qulay joyda ko‘ring.',
      manageTitle: 'Boshqarish',
      manageDescription: 'Oddiy dashboard orqali tadbirlarni yarating, tahrirlang va boshqaring.',
      participateTitle: 'Qatnashish',
      participateDescription: 'Kirish va tadbir faolligini har bir foydalanuvchi akkauntiga bog‘lang.',
      signinEyebrow: 'Qaytganingiz bilan',
      signinTitle: 'AEM ga kirish',
      signinHelper: 'Tadbirlar, faolligingiz va organizator vositalariga bitta joydan kiring.',
      signinSubmit: 'Kirish',
      signinSubmitting: 'Kirilmoqda...',
      signinFooterPrompt: 'Akkauntingiz yo‘qmi?',
      signinFooterAction: 'Yaratish',
      signupEyebrow: 'Akkaunt yaratish',
      signupTitle: 'AEM akkauntini yarating',
      signupHelper: 'Universitet emailingiz bilan tadbirlarni toping, qatnashing yoki o‘zingizning tadbiringizni boshqaring.',
      signupSubmit: 'Akkaunt yaratish',
      signupSubmitting: 'Akkaunt yaratilmoqda...',
      signupFooterPrompt: 'Akkauntingiz bormi?',
      signupFooterAction: 'Kirish',
      assistSecure: 'Xavfsiz kirish',
      assistFast: 'Tez ro‘yxatdan o‘tish',
      assistPersonal: 'Shaxsiy profil',
      passwordPlaceholder: 'Parolingizni kiriting',
      passwordCreatePlaceholder: 'Xavfsiz parol yarating',
      confirmPasswordLabel: 'Parolni tasdiqlang',
      confirmPasswordPlaceholder: 'Parolni qayta kiriting',
      confirmPasswordHint: 'Xatoni oldini olish uchun shu parolni qayta kiriting.',
      passwordMatch: 'Parollar mos keldi.',
      passwordMismatch: 'Parollar mos kelmadi.',
      passwordTooShort: 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.',
      fullNameRequired: 'Iltimos, to‘liq ismingizni kiriting.',
      passwordRuleLength: 'Kamida 8 ta belgi',
      passwordRuleLetter: 'Harflar bor',
      passwordRuleNumber: 'Raqam bor',
      passwordStrengthWeak: 'Kuchsiz parol',
      passwordStrengthGood: 'Yaxshi parol',
      passwordStrengthStrong: 'Kuchli parol',
      fullNamePlaceholder: 'To‘liq ismingiz',
      emailPlaceholder: 'your.name@ajou.uz',
      universityEmailHint: 'Universitet emailingizdan foydalaning ({domains}).',
      universityEmailRequired: 'Ro‘yxatdan faqat universitet emaili bilan o‘tish mumkin ({domains}).',
      authModeLabel: 'Autentifikatsiya rejimi',
      accountCreated: 'Akkaunt muvaffaqiyatli yaratildi. Davom etish uchun tizimga kiring.',
      welcomeBack: 'Xush kelibsiz, {name}. Yo‘naltirilmoqda...',
    },
    students: {
      welcome: 'Xush kelibsiz, {name}',
      title: 'Kelayotgan tadbirlar',
      subtitle: 'Universitetingizdagi qiziqarli tadbirlarni toping va ularga qo‘shiling',
      summary: {
        approved: 'Tasdiqlangan tadbirlar',
        joined: 'Qo‘shilganlar',
        upcoming: 'Tez orada',
        categories: 'Kategoriyalar',
      },
      emptyTitle: 'Tadbirlar topilmadi',
      emptyDescription: 'Qidiruvda boshqa kalit so‘zni sinab ko‘ring.',
      emptyNoEventsTitle: 'Hali e’lon qilingan tadbirlar yo‘q',
      emptyNoEventsDescription:
        'Keyinroq qayta tekshiring — organizatorlar tadbir e’lon qilganda ular shu yerda paydo bo‘ladi.',
      emptyFilterTitle: 'Mos tadbirlar yo‘q',
      emptyFilterDescription:
        'Boshqa so‘z bilan qidiring yoki qidiruvni tozalab, barcha tadbirlarni ko‘ring.',
      clearSearch: 'Qidiruvni tozalash',
      recommendationsTitle: 'Siz uchun tavsiya etilgan',
      noRecommendations: 'Tavsiyalar hali yo‘q. Shaxsiy takliflarni olish uchun tadbirlarni o‘rganing!',
    },
    organizerPage: {
      eyebrow: 'Organizator ish maydoni',
      title: 'Mening tadbirlarim',
      subtitle: 'Yaratgan tadbirlaringizni ko‘ring va boshqaring',
      createEvent: 'Tadbir yaratish',
      createdSuccess: 'Tadbir muvaffaqiyatli yaratildi.',
      updatedSuccess: 'Tadbir muvaffaqiyatli yangilandi.',
      deletedSuccess: 'Tadbir muvaffaqiyatli o‘chirildi.',
      createError: 'Tadbirni yaratib bo‘lmadi.',
      updateError: 'Tadbirni yangilab bo‘lmadi.',
      deleteError: 'Tadbirni o‘chirib bo‘lmadi.',
      noEventsTitle: 'Sizda hali tadbirlar yo‘q',
      noEventsDescription: 'Birinchi tadbiringizni yarating va uni shu yerda boshqaring',
      noResultsTitle: 'Tadbirlar topilmadi',
      noResultsDescription: 'Qidiruvda boshqa kalit so‘zni sinab ko‘ring.',
      deleteEyebrow: 'Tadbirni o‘chirish',
      deleteTitle: 'Haqiqatan ham bu tadbirni o‘chirmoqchimisiz?',
      deleteDescription:
        '{title} My Events, talabalar sahifasi va tafsilotlar sahifasidan olib tashlanadi.',
      deleting: 'O‘chirilmoqda...',
      delete: 'O‘chirish',
    },
    profile: {
      accountOverview: 'Akkaunt ko‘rinishi',
      personalInfo: 'Shaxsiy ma’lumotlar',
      profileSettings: 'Profil sozlamalari',
      whatYouCanDo: 'Bu yerda nimalar qilish mumkin',
      profileUpdated: 'Profil muvaffaqiyatli yangilandi.',
      photoUploaded: 'Rasm yuklandi. Profilni yangilash uchun «Saqlash» ni bosing.',
      uploadPhotoError: 'Profil rasmini yuklab bo‘lmadi.',
      updateProfileError: 'Profilni yangilab bo‘lmadi.',
      aboutNote:
        'Rasmingizni siz yaratgan yoki qatnashgan tadbirlarda boshqa talabalar ko‘radi.',
      itemName: 'To‘liq ismingizni yangilash',
      itemPhoto: 'Telefon yoki kompyuterdan profil rasmini qo‘shish',
      itemTheme: 'Yorug‘ va qorong‘i mavzuni almashtirish',
      itemLanguage: 'Interfeys tilini tanlash',
      itemNotifications: 'Email bildirishnomalarini boshqarish',
      photoHintConfigured:
        'JPG, PNG yoki WEBP, 5 MB gacha. Yuklagandan keyin «Saqlash» ni bosing.',
      photoHintFallback:
        'Rasm yuklash vaqtincha ishlamayapti. Rasm havolasini kiritishingiz mumkin.',
      uploadFromDevice: 'Qurilmadan yuklash',
      uploading: 'Yuklanmoqda...',
      light: 'Yorug‘',
      dark: 'Qorong‘i',
      english: 'Inglizcha',
      russian: 'Ruscha',
      uzbek: 'O‘zbekcha',
    },
    eventDetails: {
      backToEvents: 'Tadbirlarga qaytish',
      loadingTitle: 'Tadbir yuklanmoqda...',
      loadingDescription: 'Backend dan eng so‘nggi tadbir ma’lumotlari olinmoqda.',
      notFoundTitle: 'Tadbir topilmadi',
      notFoundDescription: 'Ochmoqchi bo‘lgan tadbiringiz mavjud emas.',
      errorTitle: 'Tadbirni yuklab bo‘lmadi',
      participate: 'Qatnashish',
      joining: 'Qo‘shilmoqda...',
      joined: 'Qo‘shilgan',
      creatorNote: 'Bu tadbirni siz yaratgansiz.',
      signInToJoin: 'Tadbirga qo‘shilish uchun tizimga kiring.',
      joinError: 'Tadbirga qo‘shilib bo‘lmadi.',
    },
    eventCard: {
      yourEvent: 'Sizning tadbiringiz',
      joined: 'Qo‘shilgan',
      edit: 'Tahrirlash',
      view: 'Ko‘rish',
      delete: 'O‘chirish',
    },
    eventForm: {
      newEvent: 'Yangi tadbir',
      existingEvent: 'Mavjud tadbir',
      createTitle: 'Tadbir yaratish',
      editTitle: 'Tadbirni tahrirlash',
      createSubmit: 'Tadbir yaratish',
      editSubmit: 'O‘zgarishlarni saqlash',
      cancelEdit: 'Tahrirni bekor qilish',
      close: 'Yopish',
      title: 'Tadbir nomi',
      description: 'Tavsif',
      date: 'Sana',
      startTime: 'Boshlanish vaqti',
      endTime: 'Tugash vaqti',
      location: 'Joylashuv',
      imageUrl: 'Rasm havolasi',
      uploadImage: 'Rasm yuklash',
      removeImage: 'Rasmni olib tashlash',
      imageHelperConfigured:
        'To‘g‘ridan-to‘g‘ri rasm havolasini kiriting, qurilmangizdan yuklang yoki standart rasm uchun bo‘sh qoldiring.',
      imageHelperFallback:
        'To‘g‘ridan-to‘g‘ri rasm havolasidan foydalaning yoki standart rasm uchun bo‘sh qoldiring.',
      defaultPreview: 'Standart tadbir rasmi preview',
      currentPreview: 'Joriy tadbir rasmi preview',
      category: 'Kategoriya',
      optionalCategory: 'Ixtiyoriy kategoriya',
      selectCategory: 'Kategoriyani tanlang yoki kiriting...',
      categoryComboboxLabel: 'Kategoriya',
      categoryListLabel: 'Mos kategoriyalar',
      toggleCategoryList: 'Kategoriya ro‘yxatini ochish yoki yopish',
      noCategoriesFound: 'Kategoriyalar topilmadi',
      useGeneralCategory: '"Umumiy" kategoriyasidan foydalaning',
      enterTitle: 'Tadbir nomini kiriting',
      describeEvent: 'Tadbirni tasvirlab bering',
      enterLocation: 'Joylashuvni kiriting',
      optionalImageUrl: 'Ixtiyoriy rasm havolasi',
      saving: 'Saqlanmoqda...',
      uploading: 'Yuklanmoqda...',
      errors: {
        title: 'Tadbir nomi majburiy.',
        description: 'Tavsif majburiy.',
        date: 'Sana majburiy.',
        startTime: 'Boshlanish vaqti majburiy.',
        endTime: 'Tugash vaqti majburiy.',
        timeFormat: 'Vaqt HH:MM formatida bo‘lishi kerak (masalan, 18:30).',
        location: 'Joylashuv majburiy.',
        endTimeOrder: 'Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak.',
        uploadImage: 'Tadbir rasmini yuklab bo‘lmadi.',
        category: 'Kategoriya majburiy.',
      },
    },
  },
}

translations.ru.students.recommendationsLoadError =
  '\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044c \u0440\u0435\u043a\u043e\u043c\u0435\u043d\u0434\u0430\u0446\u0438\u0438. \u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0447\u0443\u0442\u044c \u043f\u043e\u0437\u0436\u0435.'
translations.uz.students.recommendationsLoadError =
  'Tavsiyalarni hozir yuklab bolmadi. Birozdan keyin yana urinib koring.'
translations.ru.auth.googleDivider =
  '\u0418\u043b\u0438 \u043f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u0435 \u0447\u0435\u0440\u0435\u0437 Google'
translations.ru.auth.googleButton =
  '\u041f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u0435 \u0447\u0435\u0440\u0435\u0437 Google'
translations.ru.auth.googleLoading =
  '\u041f\u043e\u0434\u0433\u043e\u0442\u0430\u0432\u043b\u0438\u0432\u0430\u0435\u043c \u0432\u0445\u043e\u0434 \u0447\u0435\u0440\u0435\u0437 Google...'
translations.ru.auth.googleFallback =
  '\u0415\u0441\u043b\u0438 Google-\u0432\u0445\u043e\u0434 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d \u0432 \u044d\u0442\u043e\u0439 \u0441\u0440\u0435\u0434\u0435, \u0432\u043e\u0439\u0434\u0438\u0442\u0435 \u043f\u043e email \u0438 \u043f\u0430\u0440\u043e\u043b\u044e.'
translations.ru.auth.googleUnavailable =
  '\u0412\u0445\u043e\u0434 \u0447\u0435\u0440\u0435\u0437 Google \u0441\u0435\u0439\u0447\u0430\u0441 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d. \u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u043f\u043e\u0437\u0436\u0435.'
translations.uz.auth.googleDivider = 'Yoki Google orqali davom eting'
translations.uz.auth.googleButton = 'Google orqali davom eting'
translations.uz.auth.googleLoading = 'Google orqali kirish tayyorlanmoqda...'
translations.uz.auth.googleFallback =
  'Agar Google orqali kirish bu muhitda mavjud bolmasa, email va parol orqali kiring.'
translations.uz.auth.googleUnavailable =
  'Google orqali kirish hozircha mavjud emas. Keyinroq yana urinib koring.'
translations.ru.common.retry = '\u041f\u043e\u0432\u0442\u043e\u0440\u0438\u0442\u044c'
translations.uz.common.retry = 'Qayta urinish'
translations.en.eventCard.join = 'Join'
translations.ru.eventCard.join = '\u041f\u0440\u0438\u0441\u043e\u0435\u0434\u0438\u043d\u0438\u0442\u044c\u0441\u044f'
translations.uz.eventCard.join = 'Qoshilish'
translations.en.adminPage.snapshotEyebrow = 'Platform snapshot'
translations.en.adminPage.snapshotTitle = 'Live admin overview'
translations.en.adminPage.snapshotUsersNote = 'registered'
translations.en.adminPage.snapshotEventsNote = 'all time'
translations.en.adminPage.snapshotApprovedNote = '{rate}% of events'
translations.en.adminPage.snapshotAttendedNote = 'check-ins'
translations.en.adminPage.snapshotWaitlistedNote = 'in queue'
translations.en.adminPage.snapshotNoShowsNote = '{rate}% miss rate'
translations.en.adminPage.breakdownTitle = 'Event status breakdown'
translations.en.adminPage.breakdownApproved = 'Approved'
translations.en.adminPage.breakdownFinished = 'Finished'
translations.en.adminPage.breakdownPending = 'Pending'
translations.en.adminPage.breakdownRejected = 'Rejected'
translations.en.adminPage.breakdownUpcoming = 'Upcoming'
translations.en.adminPage.breakdownInProgress = 'In progress'
translations.en.adminPage.approvalRateLabel = 'Approval rate'
translations.en.adminPage.completionRateLabel = 'Completion rate'
translations.en.adminPage.activeEventsLabel = 'Active events'
translations.en.adminPage.funnelTitle = 'Participation funnel'
translations.en.adminPage.funnelJoined = 'Joined'
translations.en.adminPage.funnelAttended = 'Attended'
translations.en.adminPage.funnelNoShow = 'No-show'
translations.en.adminPage.funnelWaitlist = 'Waitlist'
translations.en.adminPage.timelineTitle = 'Recent activity timeline — last 7 days'
translations.en.adminPage.timelineJoins = 'New joins'
translations.en.adminPage.timelineCheckIns = 'Check-ins'
translations.en.adminPage.attendanceRateTitle = 'Attendance rate'
translations.en.adminPage.attendanceRateSubtitle = 'of closed-event participants attended'
translations.en.adminPage.lifecycleTitle = 'Event lifecycle'
translations.en.adminPage.lifecycleActive = 'Active'
translations.en.adminPage.lifecycleFinished = 'Finished'
translations.en.adminPage.lifecycleInProgress = 'In progress'
translations.en.common.admin = 'Admin'
translations.en.header.menu = 'Open menu'
translations.en.header.mainNavigation = 'Main navigation'
translations.en.header.mobileNavigation = 'Mobile navigation'
translations.en.profile.noChanges = 'No changes to save'
translations.en.profile.photoUrlPlaceholder = 'https://example.com/avatar.jpg'
translations.en.auth.googlePreparing = 'Preparing Google sign-in...'
translations.en.auth.fallbackName = 'there'
translations.en.auth.genericSignInError = 'Sign in failed. Please try again.'
translations.en.eventForm.previewAlt = 'Event preview'

translations.ru.common.adminPanel = 'Админ-панель'
translations.ru.common.users = 'Пользователи'
translations.ru.common.search = 'Поиск'
translations.ru.common.status = 'Статус'
translations.ru.common.activity = 'Активность'
translations.ru.common.retry = 'Повторить'
translations.ru.common.admin = 'Админ'
translations.ru.header.notifications = 'Уведомления'
translations.ru.header.notificationsSubtitle = 'Последние обновления и напоминания.'
translations.ru.header.notificationsLoading = 'Загрузка уведомлений...'
translations.ru.header.notificationsEmpty = 'Уведомлений пока нет.'
translations.ru.header.markAllRead = 'Отметить все как прочитанные'
translations.ru.header.pendingAdminBadge = '{count} событий ожидают'
translations.ru.header.menu = 'Открыть меню'
translations.ru.header.mainNavigation = 'Главная навигация'
translations.ru.header.mobileNavigation = 'Мобильная навигация'
translations.ru.profile.noChanges = 'Нет изменений для сохранения'
translations.ru.profile.photoUrlPlaceholder = 'https://example.com/avatar.jpg'
translations.ru.auth.googlePreparing = 'Подготавливаем вход через Google...'
translations.ru.auth.fallbackName = 'друг'
translations.ru.auth.genericSignInError = 'Не удалось войти. Попробуйте снова.'
translations.ru.eventForm.previewAlt = 'Предпросмотр события'
translations.ru.adminPage = translations.ru.adminPage ?? {}
translations.ru.adminPage.snapshotEyebrow = 'Срез платформы'
translations.ru.adminPage.snapshotTitle = 'Живая сводка админ-панели'
translations.ru.adminPage.snapshotUsersNote = 'зарегистрировано'
translations.ru.adminPage.snapshotEventsNote = 'за все время'
translations.ru.adminPage.snapshotApprovedNote = '{rate}% событий'
translations.ru.adminPage.snapshotAttendedNote = 'чекинов'
translations.ru.adminPage.snapshotWaitlistedNote = 'в очереди'
translations.ru.adminPage.snapshotNoShowsNote = '{rate}% неявок'
translations.ru.adminPage.breakdownTitle = 'Распределение статусов событий'
translations.ru.adminPage.breakdownApproved = 'Одобрено'
translations.ru.adminPage.breakdownFinished = 'Завершено'
translations.ru.adminPage.breakdownPending = 'На проверке'
translations.ru.adminPage.breakdownRejected = 'Отклонено'
translations.ru.adminPage.breakdownUpcoming = 'Предстоящие'
translations.ru.adminPage.breakdownInProgress = 'В процессе'
translations.ru.adminPage.approvalRateLabel = 'Доля одобрения'
translations.ru.adminPage.completionRateLabel = 'Доля завершения'
translations.ru.adminPage.activeEventsLabel = 'Активные события'
translations.ru.adminPage.funnelTitle = 'Воронка участия'
translations.ru.adminPage.funnelJoined = 'Записались'
translations.ru.adminPage.funnelAttended = 'Посетили'
translations.ru.adminPage.funnelNoShow = 'Не пришли'
translations.ru.adminPage.funnelWaitlist = 'Лист ожидания'
translations.ru.adminPage.timelineTitle = 'Лента активности за последние 7 дней'
translations.ru.adminPage.timelineJoins = 'Новые записи'
translations.ru.adminPage.timelineCheckIns = 'Чекины'
translations.ru.adminPage.attendanceRateTitle = 'Уровень посещаемости'
translations.ru.adminPage.attendanceRateSubtitle = 'доля посетивших среди завершенных событий'
translations.ru.adminPage.lifecycleTitle = 'Жизненный цикл событий'
translations.ru.adminPage.lifecycleActive = 'Активные'
translations.ru.adminPage.lifecycleFinished = 'Завершенные'
translations.ru.adminPage.lifecycleInProgress = 'В процессе'

translations.uz.common.adminPanel = 'Admin paneli'
translations.uz.common.users = 'Foydalanuvchilar'
translations.uz.common.search = 'Qidiruv'
translations.uz.common.status = 'Holat'
translations.uz.common.activity = 'Faollik'
translations.uz.common.retry = 'Qayta urinish'
translations.uz.common.admin = 'Admin'
translations.uz.header.notifications = 'Bildirishnomalar'
translations.uz.header.notificationsSubtitle = 'So‘nggi yangilanishlar va eslatmalar.'
translations.uz.header.notificationsLoading = 'Bildirishnomalar yuklanmoqda...'
translations.uz.header.notificationsEmpty = 'Hozircha bildirishnoma yo‘q.'
translations.uz.header.markAllRead = 'Barchasini o‘qilgan deb belgilash'
translations.uz.header.pendingAdminBadge = '{count} ta tadbir kutilmoqda'
translations.uz.header.menu = 'Menyuni ochish'
translations.uz.header.mainNavigation = 'Asosiy navigatsiya'
translations.uz.header.mobileNavigation = 'Mobil navigatsiya'
translations.uz.profile.noChanges = 'Saqlash uchun o‘zgarish yo‘q'
translations.uz.profile.photoUrlPlaceholder = 'https://example.com/avatar.jpg'
translations.uz.auth.googlePreparing = 'Google orqali kirish tayyorlanmoqda...'
translations.uz.auth.fallbackName = 'do‘st'
translations.uz.auth.genericSignInError = 'Kirish amalga oshmadi. Qayta urinib ko‘ring.'
translations.uz.eventForm.previewAlt = 'Tadbir oldindan ko‘rish rasmi'
translations.uz.adminPage = translations.uz.adminPage ?? {}
translations.uz.adminPage.snapshotEyebrow = 'Platforma holati'
translations.uz.adminPage.snapshotTitle = 'Jonli admin ko‘rinishi'
translations.uz.adminPage.snapshotUsersNote = 'ro‘yxatdan o‘tgan'
translations.uz.adminPage.snapshotEventsNote = 'jami'
translations.uz.adminPage.snapshotApprovedNote = 'tadbirlarning {rate}%'
translations.uz.adminPage.snapshotAttendedNote = 'check-in'
translations.uz.adminPage.snapshotWaitlistedNote = 'navbatda'
translations.uz.adminPage.snapshotNoShowsNote = '{rate}% kelmaganlar'
translations.uz.adminPage.breakdownTitle = 'Tadbir holatlari taqsimoti'
translations.uz.adminPage.breakdownApproved = 'Tasdiqlangan'
translations.uz.adminPage.breakdownFinished = 'Yakunlangan'
translations.uz.adminPage.breakdownUpcoming = 'Kelayotgan'
translations.uz.adminPage.breakdownInProgress = 'Jarayonda'
translations.uz.adminPage.breakdownPending = 'Kutilmoqda'
translations.uz.adminPage.breakdownRejected = 'Rad etilgan'
translations.uz.adminPage.approvalRateLabel = 'Tasdiqlash darajasi'
translations.uz.adminPage.completionRateLabel = 'Yakunlash darajasi'
translations.uz.adminPage.activeEventsLabel = 'Faol tadbirlar'
translations.uz.adminPage.funnelTitle = 'Qatnashuv voronkasi'
translations.uz.adminPage.funnelJoined = 'Qo‘shilgan'
translations.uz.adminPage.funnelAttended = 'Kelgan'
translations.uz.adminPage.funnelNoShow = 'Kelmagan'
translations.uz.adminPage.funnelWaitlist = 'Kutish ro‘yxati'
translations.uz.adminPage.timelineTitle = 'So‘nggi 7 kun faollik jadvali'
translations.uz.adminPage.timelineJoins = 'Yangi qo‘shilganlar'
translations.uz.adminPage.timelineCheckIns = 'Check-inlar'
translations.uz.adminPage.attendanceRateTitle = 'Davomat darajasi'
translations.uz.adminPage.attendanceRateSubtitle = 'yakunlangan tadbir ishtirokchilaridan kelganlar ulushi'
translations.uz.adminPage.lifecycleTitle = 'Tadbir hayotiy sikli'
translations.uz.adminPage.lifecycleActive = 'Faol'
translations.uz.adminPage.lifecycleFinished = 'Yakunlangan'
translations.uz.adminPage.lifecycleInProgress = 'Jarayonda'

const LANGUAGE_STORAGE_KEY = 'aem-language'
const supportedLanguages = ['en', 'ru', 'uz']

function getValueByPath(source, path) {
  return path.split('.').reduce((current, part) => current?.[part], source)
}

function interpolate(template, variables = {}) {
  if (typeof template !== 'string') {
    return template
  }

  return template.replace(/\{(\w+)\}/g, (_, key) => variables[key] ?? `{${key}}`)
}

export function normalizeLanguageCode(value) {
  return supportedLanguages.includes(value) ? value : 'en'
}

export function getStoredLanguageCode() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'en'
  }

  // Links such as /students?lang=uz open in that language.
  const linkLanguage = new URLSearchParams(window.location.search).get('lang')
  if (supportedLanguages.includes(linkLanguage)) {
    return linkLanguage
  }

  const browserLanguage = window.navigator.language?.slice(0, 2)
  return normalizeLanguageCode(window.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? browserLanguage)
}

export function storeLanguageCode(value) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return
  }

  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalizeLanguageCode(value))
}

export function translateForLanguage(languageCode, path, variables = {}) {
  const normalizedLanguage = normalizeLanguageCode(languageCode)
  const fallback = getValueByPath(translations.en, path)
  const value = getValueByPath(translations[normalizedLanguage], path) ?? fallback ?? path
  return interpolate(value, variables)
}

export function getLanguageLocale(languageCode) {
  switch (normalizeLanguageCode(languageCode)) {
    case 'ru':
      return 'ru-RU'
    case 'uz':
      return 'uz-UZ'
    default:
      return 'en-US'
  }
}

// Admin panel redesign
translations.en.adminPage.approveSelected = 'Approve selected ({count})'
translations.en.adminPage.approveSelectedSuccess = '{count} event(s) approved.'
translations.en.adminPage.participants = 'Participants'
translations.en.adminPage.capacityLabel = 'Capacity'
translations.en.adminPage.broadcast = { ...(translations.en.adminPage.broadcast || {}), newAnnouncement: 'New announcement', hideComposer: 'Close' }
translations.ru.adminPage.approveSelected = 'Одобрить выбранные ({count})'
translations.ru.adminPage.approveSelectedSuccess = 'Одобрено событий: {count}.'
translations.ru.adminPage.participants = 'Участники'
translations.ru.adminPage.capacityLabel = 'Мест'
translations.ru.adminPage.broadcast = { ...(translations.ru.adminPage.broadcast || {}), newAnnouncement: 'Новое объявление', hideComposer: 'Закрыть' }
translations.uz.adminPage.approveSelected = 'Tanlanganlarni tasdiqlash ({count})'
translations.uz.adminPage.approveSelectedSuccess = '{count} ta tadbir tasdiqlandi.'
translations.uz.adminPage.participants = 'Qatnashchilar'
translations.uz.adminPage.capacityLabel = 'Joylar'
translations.uz.adminPage.broadcast = { ...(translations.uz.adminPage.broadcast || {}), newAnnouncement: 'Yangi e‘lon', hideComposer: 'Yopish' }

// Profile photo: plain-language link option
translations.en.profile.useImageLink = 'Use an image link instead'
translations.ru.profile.useImageLink = 'Указать ссылку на изображение'
translations.uz.profile.useImageLink = 'Rasm havolasini kiritish'

// Admin overview (plain-language dashboard)
translations.en.adminPage.overview = {
  title: 'Overview',
  subtitle: 'How the platform is doing right now.',
  pendingAttention: '{count} event(s) are waiting for your review.',
  reviewNow: 'Review now',
  allCaughtUp: 'All caught up — no events are waiting for review.',
  usersLabel: 'Students',
  usersExplain: 'People who have an account.',
  liveLabel: 'Live events',
  liveExplain: 'Approved and not finished yet. {finished} already finished.',
  signupsLabel: 'Event sign-ups',
  signupsExplain: 'Places students have taken across all events.',
  signupsExplainWaitlist: 'Places taken across all events, plus {count} on waiting lists.',
  turnoutLabel: 'Turnout',
  turnoutExplain: '{attended} of {total} signed-up students came to finished events.',
  turnoutEmpty: 'Shown after the first event with check-ins ends.',
  activityTitle: 'Sign-ups this week',
  activitySummary: '{joins} sign-ups and {checkIns} check-ins in the last 7 days.',
  activityEmpty: 'No sign-ups in the last 7 days yet.',
  activityAria: '{joins} event sign-ups in the last 7 days, by day',
  newEvents: 'Newest events',
  newUsers: 'Newest students',
  latestSignups: 'Latest sign-ups',
}
translations.ru.adminPage.overview = {
  title: 'Обзор',
  subtitle: 'Как сейчас работает платформа.',
  pendingAttention: 'Событий ждут вашей проверки: {count}.',
  reviewNow: 'Проверить',
  allCaughtUp: 'Всё проверено — новых событий на проверке нет.',
  usersLabel: 'Студенты',
  usersExplain: 'Люди с аккаунтом на платформе.',
  liveLabel: 'Активные события',
  liveExplain: 'Одобрены и ещё не завершились. Уже прошло: {finished}.',
  signupsLabel: 'Записи на события',
  signupsExplain: 'Сколько мест заняли студенты во всех событиях.',
  signupsExplainWaitlist: 'Занятые места во всех событиях, ещё {count} в листе ожидания.',
  turnoutLabel: 'Явка',
  turnoutExplain: 'Пришли {attended} из {total} записавшихся на завершённые события.',
  turnoutEmpty: 'Появится после первого завершённого события с отметками.',
  activityTitle: 'Записи за неделю',
  activitySummary: 'За 7 дней: записей — {joins}, отметок — {checkIns}.',
  activityEmpty: 'За последние 7 дней записей пока нет.',
  activityAria: 'Записи на события за 7 дней по дням: {joins}',
  newEvents: 'Новые события',
  newUsers: 'Новые студенты',
  latestSignups: 'Последние записи',
}
translations.uz.adminPage.overview = {
  title: 'Umumiy holat',
  subtitle: 'Platforma hozir qanday ishlayapti.',
  pendingAttention: '{count} ta tadbir sizning tekshiruvingizni kutyapti.',
  reviewNow: 'Tekshirish',
  allCaughtUp: 'Hammasi tekshirilgan — kutayotgan tadbir yo‘q.',
  usersLabel: 'Talabalar',
  usersExplain: 'Akkaunti bor foydalanuvchilar.',
  liveLabel: 'Faol tadbirlar',
  liveExplain: 'Tasdiqlangan va hali tugamagan. {finished} tasi tugagan.',
  signupsLabel: 'Tadbirlarga yozilishlar',
  signupsExplain: 'Talabalar barcha tadbirlarda egallagan joylar.',
  signupsExplainWaitlist: 'Barcha tadbirlardagi band joylar, yana {count} kishi navbatda.',
  turnoutLabel: 'Qatnashish',
  turnoutExplain: 'Tugagan tadbirlarga yozilgan {total} kishidan {attended} tasi keldi.',
  turnoutEmpty: 'Belgilangan birinchi tadbir tugagach ko‘rinadi.',
  activityTitle: 'Shu haftadagi yozilishlar',
  activitySummary: 'Oxirgi 7 kunda {joins} ta yozilish va {checkIns} ta kelish belgisi.',
  activityEmpty: 'Oxirgi 7 kunda hali yozilish yo‘q.',
  activityAria: 'Oxirgi 7 kundagi yozilishlar kunlar bo‘yicha: {joins}',
  newEvents: 'Yangi tadbirlar',
  newUsers: 'Yangi talabalar',
  latestSignups: 'Oxirgi yozilishlar',
}

// Singular like count ("1 like")
for (const [lang, one, many] of [
  ['en', '{count} like', '{count} likes'],
  ['ru', 'Нравится: {count}', 'Нравится: {count}'],
  ['uz', '{count} ta yoqtirish', '{count} ta yoqtirish'],
]) {
  for (const section of ['eventCard', 'eventDetails']) {
    translations[lang][section] = {
      likesCount: many,
      ...(translations[lang][section] || {}),
      likesCountOne: one,
    }
  }
}

// My Events rows, Profile shortcuts and plain role names
translations.en.common.defaultStudent = 'Student'
const organizerAndProfileText = {
  en: {
    organizer: {
      summaryLabel: 'Your events at a glance',
      summaryChip: { pending: 'waiting for review', live: 'live', rejected: 'need changes', finished: 'finished' },
      status: { pending: 'Waiting for review', rejected: 'Needs changes', live: 'Live', now: 'Happening now', finished: 'Finished' },
      pastTitle: 'Past events ({count})',
      row: {
        signups: '{count} signed up',
        signupsOf: '{count} of {capacity} places taken',
        waitlist: '{count} on waiting list',
        attended: '{attended} of {total} came',
        rejectedReason: 'Admin’s reason:',
        noReason: 'No reason was given.',
        rejectedHelp: 'Edit the event to fix it — it goes back for review automatically.',
        pendingHelp: 'An admin will review it soon. Students can’t see it until it is approved.',
        open: 'Open',
      },
    },
    profile: {
      notificationsLabel: 'Notifications about my events',
      notificationsHint: 'Sign-up confirmations, reminders and approval news under the bell icon.',
      shortcutsTitle: 'Your events',
      shortcutJoined: 'Events I joined',
      shortcutMine: 'Events I created',
      shortcutBrowse: 'Browse all events',
    },
  },
  ru: {
    organizer: {
      summaryLabel: 'Ваши события коротко',
      summaryChip: { pending: 'на проверке', live: 'опубликовано', rejected: 'нужно исправить', finished: 'завершено' },
      status: { pending: 'На проверке', rejected: 'Нужно исправить', live: 'Опубликовано', now: 'Идёт сейчас', finished: 'Завершено' },
      pastTitle: 'Прошедшие события ({count})',
      row: {
        signups: 'Записались: {count}',
        signupsOf: 'Занято мест: {count} из {capacity}',
        waitlist: 'в листе ожидания: {count}',
        attended: 'Пришли {attended} из {total}',
        rejectedReason: 'Причина от администратора:',
        noReason: 'Причина не указана.',
        rejectedHelp: 'Отредактируйте событие — оно снова уйдёт на проверку.',
        pendingHelp: 'Администратор скоро проверит. До одобрения студенты его не видят.',
        open: 'Открыть',
      },
    },
    profile: {
      notificationsLabel: 'Уведомления о моих событиях',
      notificationsHint: 'Подтверждения записи, напоминания и решения по проверке — под значком колокольчика.',
      shortcutsTitle: 'Ваши события',
      shortcutJoined: 'Куда я записался',
      shortcutMine: 'Созданные мной',
      shortcutBrowse: 'Все события',
    },
  },
  uz: {
    organizer: {
      summaryLabel: 'Tadbirlaringiz qisqacha',
      summaryChip: { pending: 'tekshiruvda', live: 'e’lon qilingan', rejected: 'tuzatish kerak', finished: 'tugagan' },
      status: { pending: 'Tekshiruvda', rejected: 'Tuzatish kerak', live: 'E’lon qilingan', now: 'Hozir bo‘lyapti', finished: 'Tugagan' },
      pastTitle: 'O‘tgan tadbirlar ({count})',
      row: {
        signups: '{count} kishi yozildi',
        signupsOf: '{capacity} ta joydan {count} tasi band',
        waitlist: '{count} kishi navbatda',
        attended: '{total} kishidan {attended} tasi keldi',
        rejectedReason: 'Admin sababi:',
        noReason: 'Sabab ko‘rsatilmagan.',
        rejectedHelp: 'Tadbirni tahrirlang — u avtomatik qayta tekshiruvga yuboriladi.',
        pendingHelp: 'Admin tez orada tekshiradi. Tasdiqlanmaguncha talabalar uni ko‘rmaydi.',
        open: 'Ochish',
      },
    },
    profile: {
      notificationsLabel: 'Tadbirlarim haqida bildirishnomalar',
      notificationsHint: 'Yozilish tasdig‘i, eslatmalar va tekshiruv natijalari qo‘ng‘iroqcha belgisida.',
      shortcutsTitle: 'Tadbirlaringiz',
      shortcutJoined: 'Men yozilgan tadbirlar',
      shortcutMine: 'Men yaratgan tadbirlar',
      shortcutBrowse: 'Barcha tadbirlar',
    },
  },
}
for (const [lang, text] of Object.entries(organizerAndProfileText)) {
  translations[lang].organizerPage = { ...(translations[lang].organizerPage || {}), ...text.organizer }
  translations[lang].profile = { ...(translations[lang].profile || {}), ...text.profile }
}
translations.uz.organizerPage.reviewSummary = 'Qaysi tadbirlar tasdiq kutayotganini va qaysilari e’lon qilinganini shu yerda kuzating.'
translations.ru.organizerPage.reviewSummary = 'Здесь видно, какие события ещё ждут одобрения, а какие уже опубликованы.'

// Joined Events page (all three languages)
const joinedEventsText = {
  en: {
    title: 'My Joined Events',
    subtitle: 'Events you signed up for, soonest first.',
    summaryLabel: 'Your sign-ups at a glance',
    summaryChip: { going: 'going', waitlist: 'on waiting list', attended: 'attended' },
    status: {
      going: 'You’re going',
      now: 'Happening now',
      waitlist: 'On waiting list',
      waitlistPosition: 'On waiting list — #{position}',
      attended: 'You attended',
      ended: 'Event ended',
    },
    passHint: 'Show the QR code on your ticket at the door.',
    waitlistHint: 'If a place frees up, you get it automatically and we’ll notify you.',
    showPass: 'Open ticket',
    open: 'Open',
    cancelPlace: 'Cancel my place',
    leaveWaitlist: 'Leave waiting list',
    pastTitle: 'Past events ({count})',
    confirmCancelTitle: 'Cancel your place?',
    confirmCancelText: 'You’ll lose your place at “{title}”. If the event is full, it goes to the next person on the waiting list.',
    confirmLeaveTitle: 'Leave the waiting list?',
    confirmLeaveText: 'You’ll lose your spot in the queue for “{title}”.',
    keepPlace: 'Keep my place',
    stayInQueue: 'Stay in queue',
    placeCancelled: 'Your place at “{title}” was cancelled.',
    leftWaitlist: 'You left the waiting list for “{title}”.',
    cancelling: 'Cancelling...',
    cancelError: 'Could not cancel. Please try again.',
    loadError: 'Could not load your events.',
    loadingTitle: 'Loading your events...',
    emptyTitle: 'You haven’t joined any events yet',
    emptyDescription: 'Find an event you like and press Join — it will show up here.',
    noMatchesTitle: 'Nothing matches your search',
    noMatchesDescription: 'Try a different word or clear the search box.',
    browseEvents: 'Browse events',
  },
  ru: {
    title: 'Мои записи',
    subtitle: 'События, на которые вы записались, ближайшие — сверху.',
    summaryLabel: 'Ваши записи коротко',
    summaryChip: { going: 'иду', waitlist: 'в листе ожидания', attended: 'посетил(а)' },
    status: {
      going: 'Вы идёте',
      now: 'Идёт сейчас',
      waitlist: 'В листе ожидания',
      waitlistPosition: 'В листе ожидания — №{position}',
      attended: 'Вы посетили',
      ended: 'Событие завершилось',
    },
    passHint: 'Покажите QR-код на билете при входе.',
    waitlistHint: 'Если место освободится, оно автоматически станет вашим — мы сообщим.',
    showPass: 'Открыть билет',
    open: 'Открыть',
    cancelPlace: 'Отменить запись',
    leaveWaitlist: 'Покинуть лист ожидания',
    pastTitle: 'Прошедшие события ({count})',
    confirmCancelTitle: 'Отменить запись?',
    confirmCancelText: 'Вы потеряете место на «{title}». Если мест нет, оно перейдёт следующему в листе ожидания.',
    confirmLeaveTitle: 'Покинуть лист ожидания?',
    confirmLeaveText: 'Вы потеряете очередь на «{title}».',
    keepPlace: 'Оставить запись',
    stayInQueue: 'Остаться в очереди',
    placeCancelled: 'Запись на «{title}» отменена.',
    leftWaitlist: 'Вы покинули лист ожидания на «{title}».',
    cancelling: 'Отменяем...',
    cancelError: 'Не удалось отменить. Попробуйте ещё раз.',
    loadError: 'Не удалось загрузить ваши события.',
    loadingTitle: 'Загружаем ваши события...',
    emptyTitle: 'Вы пока никуда не записались',
    emptyDescription: 'Найдите интересное событие и нажмите «Записаться» — оно появится здесь.',
    noMatchesTitle: 'Ничего не найдено',
    noMatchesDescription: 'Попробуйте другое слово или очистите поиск.',
    browseEvents: 'Смотреть события',
  },
  uz: {
    title: 'Men yozilgan tadbirlar',
    subtitle: 'Siz yozilgan tadbirlar, eng yaqini tepada.',
    summaryLabel: 'Yozilishlaringiz qisqacha',
    summaryChip: { going: 'boraman', waitlist: 'navbatda', attended: 'qatnashdim' },
    status: {
      going: 'Siz borasiz',
      now: 'Hozir bo‘lyapti',
      waitlist: 'Navbatdasiz',
      waitlistPosition: 'Navbatdasiz — {position}-o‘rin',
      attended: 'Siz qatnashdingiz',
      ended: 'Tadbir tugagan',
    },
    passHint: 'Kirishda chiptadagi QR kodni ko‘rsating.',
    waitlistHint: 'Joy bo‘shasa, u avtomatik sizniki bo‘ladi va xabar beramiz.',
    showPass: 'Chiptani ochish',
    open: 'Ochish',
    cancelPlace: 'Yozilishni bekor qilish',
    leaveWaitlist: 'Navbatdan chiqish',
    pastTitle: 'O‘tgan tadbirlar ({count})',
    confirmCancelTitle: 'Yozilishni bekor qilasizmi?',
    confirmCancelText: '“{title}” dagi joyingiz yo‘qoladi. Joy qolmagan bo‘lsa, u navbatdagi kishiga o‘tadi.',
    confirmLeaveTitle: 'Navbatdan chiqasizmi?',
    confirmLeaveText: '“{title}” uchun navbatdagi o‘rningiz yo‘qoladi.',
    keepPlace: 'Joyimni saqlash',
    stayInQueue: 'Navbatda qolish',
    placeCancelled: '“{title}” ga yozilishingiz bekor qilindi.',
    leftWaitlist: '“{title}” navbatidan chiqdingiz.',
    cancelling: 'Bekor qilinmoqda...',
    cancelError: 'Bekor qilib bo‘lmadi. Qayta urinib ko‘ring.',
    loadError: 'Tadbirlaringizni yuklab bo‘lmadi.',
    loadingTitle: 'Tadbirlaringiz yuklanmoqda...',
    emptyTitle: 'Siz hali hech qaysi tadbirga yozilmagansiz',
    emptyDescription: 'Yoqqan tadbirni topib "Qo‘shilish" ni bosing — u shu yerda chiqadi.',
    noMatchesTitle: 'Hech narsa topilmadi',
    noMatchesDescription: 'Boshqa so‘z bilan qidiring yoki qidiruvni tozalang.',
    browseEvents: 'Tadbirlarni ko‘rish',
  },
}
for (const [lang, text] of Object.entries(joinedEventsText)) {
  translations[lang].joinedEventsPage = { ...(translations[lang].joinedEventsPage || {}), ...text }
}

// Create / edit event form
const eventFormText = {
  en: {
    createTitle: 'Create event',
    createSubtitle: 'Fields marked * are required.',
    editTitle: 'Edit event',
    editSubtitle: 'Change what you need and save.',
    close: 'Close',
    optional: 'optional',
    titleLabel: 'Event title',
    titlePlaceholder: 'e.g. Spring Hackathon 2027',
    dateLabel: 'Date',
    startLabel: 'Starts at',
    endLabel: 'Ends at',
    locationLabel: 'Location',
    locationPlaceholder: 'Building and room, e.g. Main building, room 301',
    categoryLabel: 'Category',
    capacityLabel: 'Places',
    capacityPlaceholder: 'Leave empty for no limit',
    descriptionLabel: 'Description',
    descriptionPlaceholder: 'What will happen, who it is for, what to bring.',
    coverLabel: 'Cover image',
    posterPreview: 'This is how your poster will look',
    coverHint: 'JPG, PNG or WEBP, up to 5 MB. Without a picture, the event gets its own pattern.',
    coverUnavailable: 'Image upload is not available right now.',
    uploadImage: 'Upload image',
    replaceImage: 'Replace image',
    removeImage: 'Remove',
    uploading: 'Uploading...',
    saving: 'Saving...',
    submitCreate: 'Send for review',
    saveChanges: 'Save changes',
    createNextStep: 'An admin reviews new events. Students see it once it is approved.',
    editNextStep: 'People who signed up are notified if the time or place changes.',
    editApprovedNote: 'This event is live. Changing the title, description or category sends it back for review; changing the time or place notifies everyone who signed up.',
    rejectedTitle: 'Admin’s reason for rejecting:',
    rejectedHelp: 'Fix this and save — the event goes back for review automatically.',
    discardConfirm: 'Close the form? What you typed will be lost.',
    errors: {
      titleRequired: 'Enter a title.',
      titleTooLong: 'The title can be at most {max} characters.',
      dateRequired: 'Choose a date.',
      datePast: 'The date cannot be in the past.',
      startRequired: 'Choose a start time.',
      timeInvalid: 'Use a time like 14:30.',
      endBeforeStart: 'The end time must be after the start time.',
      locationRequired: 'Enter where it takes place.',
      categoryRequired: 'Choose a category.',
      descriptionRequired: 'Add a short description.',
      capacityInvalid: 'Enter a whole number of 1 or more, or leave it empty.',
      fixFields: 'Please fix the highlighted fields ({count}).',
      serverFields: 'Please check the highlighted fields.',
      uploadFailed: 'Could not upload the image. Please try again.',
      signedOut: 'Your sign-in expired. Please sign in again.',
      slow: 'The server is taking too long. Please try again in a moment.',
      offline: 'Could not reach the server. Check your connection and try again.',
      saveFailed: 'Could not save the event. Please try again.',
    },
  },
  ru: {
    createTitle: 'Новое событие',
    createSubtitle: 'Поля со * обязательны.',
    editTitle: 'Редактировать событие',
    editSubtitle: 'Измените нужное и сохраните.',
    close: 'Закрыть',
    optional: 'необязательно',
    titleLabel: 'Название',
    titlePlaceholder: 'например, Весенний хакатон 2027',
    dateLabel: 'Дата',
    startLabel: 'Начало',
    endLabel: 'Конец',
    locationLabel: 'Место',
    locationPlaceholder: 'Корпус и аудитория, например, главный корпус, 301',
    categoryLabel: 'Категория',
    capacityLabel: 'Мест',
    capacityPlaceholder: 'Оставьте пустым — без ограничения',
    descriptionLabel: 'Описание',
    descriptionPlaceholder: 'Что будет, для кого, что взять с собой.',
    coverLabel: 'Обложка',
    posterPreview: 'Так будет выглядеть афиша',
    coverHint: 'JPG, PNG или WEBP, до 5 МБ. Без картинки событие получит свой узор.',
    coverUnavailable: 'Загрузка изображений сейчас недоступна.',
    uploadImage: 'Загрузить',
    replaceImage: 'Заменить',
    removeImage: 'Убрать',
    uploading: 'Загрузка...',
    saving: 'Сохраняем...',
    submitCreate: 'Отправить на проверку',
    saveChanges: 'Сохранить',
    createNextStep: 'Новые события проверяет администратор. Студенты увидят его после одобрения.',
    editNextStep: 'Записавшиеся получат уведомление, если изменится время или место.',
    editApprovedNote: 'Событие опубликовано. Изменение названия, описания или категории отправит его на повторную проверку; изменение времени или места — уведомит всех записавшихся.',
    rejectedTitle: 'Причина отклонения:',
    rejectedHelp: 'Исправьте и сохраните — событие снова уйдёт на проверку.',
    discardConfirm: 'Закрыть форму? Введённые данные будут потеряны.',
    errors: {
      titleRequired: 'Введите название.',
      titleTooLong: 'Название — не более {max} символов.',
      dateRequired: 'Выберите дату.',
      datePast: 'Дата не может быть в прошлом.',
      startRequired: 'Выберите время начала.',
      timeInvalid: 'Укажите время в формате 14:30.',
      endBeforeStart: 'Конец должен быть позже начала.',
      locationRequired: 'Укажите место проведения.',
      categoryRequired: 'Выберите категорию.',
      descriptionRequired: 'Добавьте короткое описание.',
      capacityInvalid: 'Введите целое число от 1 или оставьте пустым.',
      fixFields: 'Исправьте отмеченные поля ({count}).',
      serverFields: 'Проверьте отмеченные поля.',
      uploadFailed: 'Не удалось загрузить изображение. Попробуйте ещё раз.',
      signedOut: 'Сеанс истёк. Войдите снова.',
      slow: 'Сервер отвечает слишком долго. Попробуйте чуть позже.',
      offline: 'Нет связи с сервером. Проверьте интернет и попробуйте снова.',
      saveFailed: 'Не удалось сохранить событие. Попробуйте ещё раз.',
    },
  },
  uz: {
    createTitle: 'Yangi tadbir',
    createSubtitle: '* belgili maydonlar majburiy.',
    editTitle: 'Tadbirni tahrirlash',
    editSubtitle: 'Keraklisini o‘zgartirib, saqlang.',
    close: 'Yopish',
    optional: 'ixtiyoriy',
    titleLabel: 'Tadbir nomi',
    titlePlaceholder: 'masalan, Bahorgi xakaton 2027',
    dateLabel: 'Sana',
    startLabel: 'Boshlanishi',
    endLabel: 'Tugashi',
    locationLabel: 'Joy',
    locationPlaceholder: 'Bino va xona, masalan, bosh bino, 301-xona',
    categoryLabel: 'Toifa',
    capacityLabel: 'Joylar soni',
    capacityPlaceholder: 'Cheklovsiz bo‘lsa, bo‘sh qoldiring',
    descriptionLabel: 'Tavsif',
    descriptionPlaceholder: 'Nima bo‘ladi, kimlar uchun, nima olib kelish kerak.',
    coverLabel: 'Muqova rasmi',
    posterPreview: 'Afishangiz shunday chiqadi',
    coverHint: 'JPG, PNG yoki WEBP, 5 MB gacha. Rasm bo‘lmasa, tadbir o‘z naqshini oladi.',
    coverUnavailable: 'Rasm yuklash hozircha ishlamayapti.',
    uploadImage: 'Rasm yuklash',
    replaceImage: 'Almashtirish',
    removeImage: 'Olib tashlash',
    uploading: 'Yuklanmoqda...',
    saving: 'Saqlanmoqda...',
    submitCreate: 'Tekshiruvga yuborish',
    saveChanges: 'Saqlash',
    createNextStep: 'Yangi tadbirlarni admin tekshiradi. Tasdiqlangach talabalar ko‘radi.',
    editNextStep: 'Vaqt yoki joy o‘zgarsa, yozilganlarga xabar boradi.',
    editApprovedNote: 'Tadbir e’lon qilingan. Nomi, tavsifi yoki toifasini o‘zgartirsangiz, qayta tekshiruvga ketadi; vaqt yoki joyni o‘zgartirsangiz, yozilganlarning hammasiga xabar boradi.',
    rejectedTitle: 'Rad etish sababi:',
    rejectedHelp: 'Tuzatib saqlang — tadbir avtomatik qayta tekshiruvga ketadi.',
    discardConfirm: 'Forma yopilsinmi? Yozganlaringiz o‘chib ketadi.',
    errors: {
      titleRequired: 'Nomini kiriting.',
      titleTooLong: 'Nomi ko‘pi bilan {max} belgi bo‘lishi mumkin.',
      dateRequired: 'Sanani tanlang.',
      datePast: 'Sana o‘tgan kun bo‘lishi mumkin emas.',
      startRequired: 'Boshlanish vaqtini tanlang.',
      timeInvalid: 'Vaqtni 14:30 ko‘rinishida kiriting.',
      endBeforeStart: 'Tugash vaqti boshlanishdan keyin bo‘lishi kerak.',
      locationRequired: 'Qayerda bo‘lishini yozing.',
      categoryRequired: 'Toifani tanlang.',
      descriptionRequired: 'Qisqa tavsif qo‘shing.',
      capacityInvalid: '1 yoki undan katta butun son kiriting yoki bo‘sh qoldiring.',
      fixFields: 'Belgilangan maydonlarni to‘g‘rilang ({count}).',
      serverFields: 'Belgilangan maydonlarni tekshiring.',
      uploadFailed: 'Rasmni yuklab bo‘lmadi. Qayta urinib ko‘ring.',
      signedOut: 'Seans tugadi. Qaytadan kiring.',
      slow: 'Server juda sekin javob beryapti. Birozdan keyin urinib ko‘ring.',
      offline: 'Serverga ulanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.',
      saveFailed: 'Tadbirni saqlab bo‘lmadi. Qayta urinib ko‘ring.',
    },
  },
}
for (const [lang, text] of Object.entries(eventFormText)) {
  translations[lang].eventForm = { ...(translations[lang].eventForm || {}), ...text }
}

for (const source of [eventText, siteText]) {
  for (const [lang, sections] of Object.entries(source)) {
    for (const [section, text] of Object.entries(sections)) {
      translations[lang][section] = { ...(translations[lang][section] || {}), ...text }
    }
  }
}
