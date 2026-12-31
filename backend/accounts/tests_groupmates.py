from datetime import time, timedelta

from .models import Event, Participation
from .tests_cabinet import TODAY, CabinetTestCase


class GroupmatesTests(CabinetTestCase):
    """Events tell how many of the reader's own study group are going."""

    def make_event(self, title):
        return Event.objects.create(
            creator=self.admin,
            title=title,
            description='Open to all.',
            category='sports',
            location='A-201',
            image_url='/event-images/default-event.svg',
            event_date=TODAY + timedelta(days=3),
            start_time=time(14),
            end_time=time(16),
            moderation_status=Event.ModerationStatuses.APPROVED,
            created_at=self.now,
            updated_at=self.now,
        )

    def join(self, user, event, status=Participation.Statuses.JOINED):
        Participation.objects.create(user=user, event=event, status=status, joined_at=self.now)

    def counts(self, user):
        return {row['title']: row['groupmates_count'] for row in self.call('GET', 'events/', user)['results']}

    def test_counts_the_group_without_the_reader(self):
        chess, chorus = self.make_event('Chess'), self.make_event('Chorus')
        self.join(self.student, chess)
        self.join(self.advanced, chess)
        self.join(self.other_group, chess)
        self.join(self.advanced, chorus, Participation.Statuses.WAITLISTED)
        self.assertEqual(self.counts(self.student), {'Chess': 1, 'Chorus': 0})
        self.assertEqual(self.counts(self.other_group), {'Chess': 0, 'Chorus': 0})
        # Someone without a group is not grouped with others without one.
        self.assertEqual(self.counts(self.curator), {'Chess': 0, 'Chorus': 0})
        self.assertEqual(self.call('GET', f'events/{chess.id}/', self.student)['groupmates_count'], 1)

    def test_visitors_see_no_groups(self):
        self.join(self.student, self.make_event('Chess'))
        row = self.client.get('/api/events/').json()['results'][0]
        self.assertEqual(row['groupmates_count'], 0)
