from rest_framework import status
from rest_framework.response import Response

from . import surveys
from .cabinet import CabinetError
from .cabinet_views import CabinetAPIView
from .models import AdminAuditLog, Survey
from .views import log_admin_action


class SurveyListAPIView(CabinetAPIView):
    """Surveys that wait for this student, and those they have answered."""

    def get(self, request):
        return Response({'surveys': surveys.get_student_surveys(self.user)})


class SurveyAPIView(CabinetAPIView):
    def get(self, request, survey_id):
        return Response({'survey': surveys.get_for_student(self.user, survey_id)})

    def post(self, request, survey_id):
        """Sends the answers. They are final."""
        surveys.submit(self.user, survey_id, self.get_data().get('answers'))
        return Response({'survey': surveys.get_for_student(self.user, survey_id)}, status=status.HTTP_201_CREATED)


class StaffAPIView(CabinetAPIView):
    def get_own(self, survey_id):
        survey, _groups, is_own = surveys.get_for_staff(self.user, survey_id)
        if not is_own:
            raise CabinetError('not_allowed', 'This is somebody else\'s survey.', 403)
        return survey

    def respond(self, survey_id, status_code=status.HTTP_200_OK):
        return Response(
            {'survey': surveys.serialize_detail(*surveys.get_for_staff(self.user, survey_id))}, status=status_code,
        )

    def log(self, action, survey):
        if self.user.has_full_admin_access:
            log_admin_action(self.user, action, 'survey', survey.id, {'title': survey.title})


class StaffSurveyListAPIView(StaffAPIView):
    def get(self, request):
        return Response(surveys.get_staff_surveys(self.user, request.query_params.get('role')))

    def post(self, request):
        survey = surveys.save_survey(self.user, self.get_data())
        if survey.role == Survey.Roles.ADMIN and survey.state != 'draft':
            self.log(AdminAuditLog.Actions.SURVEY_SENT, survey)
        return self.respond(survey.id, status.HTTP_201_CREATED)


class StaffSurveyAPIView(StaffAPIView):
    def get(self, request, survey_id):
        return self.respond(survey_id)

    def put(self, request, survey_id):
        survey = self.get_own(survey_id)
        was_draft = survey.state == 'draft'
        survey = surveys.save_survey(self.user, self.get_data(), survey)
        if was_draft and survey.role == Survey.Roles.ADMIN and survey.state != 'draft':
            self.log(AdminAuditLog.Actions.SURVEY_SENT, survey)
        return self.respond(survey.id)

    def delete(self, request, survey_id):
        survey, _groups, is_own = surveys.get_for_staff(self.user, survey_id)
        # Super admins can take down anyone's survey.
        if not is_own and not self.user.has_full_admin_access:
            raise CabinetError('not_allowed', 'This is somebody else\'s survey.', 403)
        if survey.state != 'draft':
            self.log(AdminAuditLog.Actions.SURVEY_DELETED, survey)
        surveys.delete_survey(survey)
        return Response(status=status.HTTP_204_NO_CONTENT)


class StaffSurveyCloseAPIView(StaffAPIView):
    def post(self, request, survey_id):
        surveys.close_survey(self.get_own(survey_id))
        return self.respond(survey_id)


class StaffSurveyRemindAPIView(StaffAPIView):
    """The author reminds everybody or one group; a curator their own groups."""

    def post(self, request, survey_id):
        survey, groups, is_own = surveys.get_for_staff(self.user, survey_id)
        if survey.state != 'open':
            raise CabinetError('survey_closed', 'The survey is not open.', 409)
        if not is_own and groups is None:
            raise CabinetError('not_allowed', 'This is somebody else\'s survey.', 403)
        group = self.get_data().get('group')
        if group:
            if groups is not None and group not in groups:
                raise CabinetError('curator_only', 'You are not the curator of this group.', 403)
            groups = [str(group)]
        count = surveys.remind(survey, groups)
        if not count:
            raise CabinetError('reminded_today', 'Everybody has been reminded today.', 409)
        return Response({'count': count})


class StaffSurveyPeopleAPIView(StaffAPIView):
    def get(self, request, survey_id):
        survey, groups, _is_own = surveys.get_for_staff(self.user, survey_id)
        group = request.query_params.get('group') or ''
        if groups is not None and group not in groups:
            raise CabinetError('curator_only', 'You are not the curator of this group.', 403)
        return Response({'people': surveys.get_people(survey, group)})


class StaffSurveyResultsAPIView(StaffAPIView):
    def get(self, request, survey_id):
        return Response(surveys.get_results(self.get_own(survey_id), request.query_params.get('group') or ''))
