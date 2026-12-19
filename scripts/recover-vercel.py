"""Read pinned source files only. No database, deployment or Git writes."""
import base64
import getpass
import hashlib
import json
import sys
import zipfile
from pathlib import Path, PurePosixPath
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read_file(opener, deployment, digest, token):
    url = f'https://api.vercel.com/v8/deployments/{deployment}/files/{digest}?slug=tarhan2'
    req = Request(url, headers={'Authorization': 'Bearer ' + token})
    with opener.open(req, timeout=45) as response:
        data = response.read()
    if hashlib.sha1(data).hexdigest() != digest:
        payload = json.loads(data)
        encoded = payload['data'] if isinstance(payload, dict) else payload
        data = base64.b64decode(encoded, validate=True)
    if hashlib.sha1(data).hexdigest() != digest:
        raise ValueError('Dosya kimliği uyuşmuyor')
    return data


def main():
    if not sys.stdin.isatty():
        raise SystemExit('Etkileşimli terminal kullanın.')
    token = getpass.getpass('Vercel erişim anahtarı (yalnızca yerel kullanım): ').strip()
    if not token:
        raise SystemExit('İşlem iptal edildi.')
    opener = build_opener(NoRedirect())
    for label, (deployment, files) in SNAPSHOTS.items():
        if label == 'test' and '--test' not in sys.argv:
            continue
        target = Path('tarhan360-' + label + '.zip')
        if target.exists():
            raise SystemExit(f'{target} zaten var. Üzerine yazılmadı.')
        contents = {}
        for name, digest in files.items():
            path = PurePosixPath(name)
            if '..' in path.parts or path.parts[0] not in ('api','src') or path.suffix not in ('.ts','.tsx','.css','.js'):
                raise ValueError('Beklenmeyen dosya yolu')
            print(label, name)
            contents[name] = read_file(opener, deployment, digest, token)
        with zipfile.ZipFile(target, 'x', compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in contents.items():
                archive.writestr(name, data)
        print(target, len(contents), 'dosya doğrulandı.')


SNAPSHOTS = {
    "canli": [
        "dpl_FpwcGXqcWawVwGnw7yLzbYqMSDCk",
        {
            "api/_lib/limitCataloguePreview.ts": "482cec2a45635059241f252f587fad6ea41361d0",
            "api/_lib/limitLiveHomework.ts": "d1f87eb8be4539bf9daf47be2373de832f84c211",
            "api/_lib/supabaseDailyTasksRepository.ts": "8c3d65c483b3a325412c878729040799b9e41ad4",
            "api/_lib/supabaseResourceTestsRepository.ts": "3f3f1d78e948932af01f818546ed2cb07b12abf6",
            "api/_lib/supabaseStudyRecordsRepository.ts": "4c6022a3612c1aa00bb6bb0b38475374e52282bc",
            "api/_lib/supabaseTestHomeworkRepository.ts": "c80f62c271cf41d98e5dc5b1b02b23d27389f1ec",
            "api/data.ts": "46888e8c8e5c11e1ecf3afd12ed41fc70aa905aa",
            "src/components/common/TestHomeworkPicker.tsx": "b30cdeeaf4f552d85a042ebd62b7b49e06fc3ca6",
            "src/components/student/StudentOverdueTasksView.tsx": "7c4c256e56765b631b64fb5a391b84b35414ca37",
            "src/components/student/StudentTasksView.tsx": "76349ea4b1fcf5a571417046510f0983179693f7",
            "src/components/student/StudentTodayTasksView.tsx": "02997acfe8d86ae692b71268c9219969e4d9d241",
            "src/components/student/StudentWeeklyProgram.tsx": "09db94f9cf9ac5a483ad4772ef8365e0eb1995a9",
            "src/components/student/StudyRecordModal.tsx": "533695af644b3e8d10ac62d90fd5addea2b020c6",
            "src/components/student/TestHomeworkSubmissionForm.tsx": "4a86f968b593d5a0dc7dd139e49679a156840734",
            "src/components/teacher/LimitCataloguePreview.tsx": "4fe55a47557b0c60b391ae5c04a3bb46ac770fac",
            "src/components/teacher/TaskModal.tsx": "a83b88fbc8fc377f993f8d01b13e9209a2b468e3",
            "src/components/teacher/TeacherTasksView.tsx": "3a659849bfb4c9a14081e6ed010c0bd744872f53",
            "src/context/AppContext.tsx": "27c4da7eac78a7a60d9b07e9ddcfb5a8507eeac4",
            "src/types.ts": "bb9cbab2fbe0ecbc49c4dddc756e7cd017a1e992",
            "src/utils/okulistikExcelParser.ts": "12e5bda399904a228d656d1525a98c5105d3e87c",
            "src/utils/taskAssignmentEditLock.ts": "2952f8f45b542d31d1bf5bac0e4d2147cc9efc55"
        }
    ],
    "test": [
        "dpl_6McCCeBhNwbrPWeECACfWLiUb6ZQ",
        {
            "api/_lib/assessmentAccess.ts": "d3bd9731d2008054c3fc083514a57a92173456a3",
            "api/_lib/assessmentRequest.ts": "48f2286432d0d79eb5c07a41f8f61b80c4559918",
            "api/_lib/assessmentRpc.ts": "c9de40c5e5fa64dbddbfd0ac52fc033e973e5063",
            "api/_lib/educationDatabaseClient.ts": "a11fa2d3bba135539896ed6eba4c24c52e76b8a8",
            "api/_lib/educationDatabaseRequest.ts": "f721c7a2c4439acff17eaff496783fecc4422409",
            "api/_lib/educationLevelAccess.ts": "193e350cf3ab8ede0b5ae43e2c54e4827c1690cf",
            "api/_lib/examResultsRepository.ts": "50e6a8f93332c56ba159a0b41fcf2419e00f030d",
            "api/_lib/middleSchoolPortalAccess.ts": "993a3edd8173ef76ef8ee4b97acc77c19d5e9b4e",
            "api/_lib/middleSchoolRest.ts": "d4574a03f4d9f2c69bb1a403903e68b4f9b50231",
            "api/_lib/session.ts": "85d7259a034e6b5704aabefb197c480b03a09958",
            "api/_lib/supabase.ts": "f349f03373308f6382ef0c30b683abca117d931b",
            "api/_lib/supabaseClassesRepository.ts": "4f63830e897fd9aa0f8618279acfff751a67aea2",
            "api/_lib/supabaseDailyTasksRepository.ts": "0492ccf03811a7d916c3e654948d2ee6395b73f5",
            "api/_lib/supabaseLegacyTaskTestConversion.ts": "e433693eabb8751747a07fd6ecc5d1a274129fa9",
            "api/_lib/supabaseResourceTestsRepository.ts": "1762f97ec858f61d2cd656e5e58949f2f04f5aba",
            "api/_lib/supabaseResourcesRepository.ts": "37900e904132c666f9f1d6aa89523c570a434a15",
            "api/_lib/supabaseStudyRecordsRepository.ts": "d326deb029f12858dde32de69b33b1af86992c71",
            "api/_lib/supabaseTestHomeworkRepository.ts": "c5e83ed55a000eac87939a118ef03c891ade5370",
            "api/admin-class-task-repair.ts": "d2168eb4c0a411f17aa03ac505b3d6a829dd4403",
            "api/admin-student-class-memberships.ts": "61fe546cc6765e74028db59ba230b896b7a4a562",
            "api/auth.ts": "ac3e991fad43ddae9296d226eb3a036ff1dd41c1",
            "api/data.ts": "cd3dcc02268c1710e149a250fe094193296ff10c",
            "api/exam-results.ts": "c93657509d8edc9074c79e3b8d0cb745a5c240c2",
            "api/maintenance-status.ts": "7a331b5edce3dc0cd85db53092dafb64ab74dd48",
            "api/shadow-classes.ts": "a2dc978dd131af02cfe46f9b2b4f372370d78560",
            "src/App.tsx": "f9fad5f5a311ee3a2c6031b35221d904fcf37ccb",
            "src/components/admin/AdminEducationAccessView.tsx": "4953e1ac9595e3211280d739739972b0681add89",
            "src/components/admin/AdminExamResultsView.tsx": "8cf49c8c8aa09ab194c29082b33840322d51bfd2",
            "src/components/admin/AdminTasksView.tsx": "eaba6fc077ed9b8c8a562462e6ce933d8545b36d",
            "src/components/admin/ClassDetailView.tsx": "7bf859a9910cf6abd454460f4c428e32f0eb8e7f",
            "src/components/admin/EducationDirectoryView.tsx": "3bc3728b473b65a11eecc2877122ee044f4841f5",
            "src/components/admin/InstituteDashboard.tsx": "7b46b4197e10bdc95dc260b1726902462e1abfc0",
            "src/components/common/EducationCatalogPilot.tsx": "6f8f7aa855211cfd4d0b767e774ea3a2adb3b991",
            "src/components/common/TestHomeworkPicker.tsx": "005b133d9bbbcb78ebcf85aace7550807c306c43",
            "src/components/student/StudentOverdueTasksView.tsx": "7c4c256e56765b631b64fb5a391b84b35414ca37",
            "src/components/student/StudentPerformanceView.tsx": "32ff44a39fd61d2c807f3520d4e81df6c393feac",
            "src/components/student/StudentTasksView.tsx": "76349ea4b1fcf5a571417046510f0983179693f7",
            "src/components/student/StudentTodayTasksView.tsx": "02997acfe8d86ae692b71268c9219969e4d9d241",
            "src/components/student/StudentWeeklyProgram.tsx": "09db94f9cf9ac5a483ad4772ef8365e0eb1995a9",
            "src/components/student/StudyRecordModal.tsx": "533695af644b3e8d10ac62d90fd5addea2b020c6",
            "src/components/student/TestHomeworkSubmissionForm.tsx": "4a86f968b593d5a0dc7dd139e49679a156840734",
            "src/components/teacher/ClassAnalytics.tsx": "fe3ec263d95878d473df58b9ce5bbe2df56ec2c7",
            "src/components/teacher/HighSchoolHomeworkView.tsx": "307469ed57b82d7037e5d7ba185e9b35e8077ce2",
            "src/components/teacher/LegacyTaskTestConversionPanel.tsx": "b16e03dbf4fdaa00ff46a41b12be1ad074ad3d0e",
            "src/components/teacher/ResourceTestCatalogPanel.tsx": "b3a855d5b780bbef4ecf33cf35f6e3ec08ca5be8",
            "src/components/teacher/ResourcesView.tsx": "0e694485191f7f72b4cbc06eb308c639efd378ce",
            "src/components/teacher/StudentDetail.tsx": "f953a42b6e5a2549ed336efcde120900f58ab65b",
            "src/components/teacher/TaskModal.tsx": "43cdd7017a3d3e4e162b1eb7bede2264117db2fa",
            "src/components/teacher/TeacherReports.tsx": "5d4e81e6c90b1e60700c8b1c60246935eb2336b1",
            "src/components/teacher/TeacherTasksView.tsx": "204010514c776d3e013079be37e1b141760befc9",
            "src/components/teacher/WeeklyPlanControls.tsx": "d4910afe9a056a49549c63aab2cbaa8ccc00a019",
            "src/components/teacher/WeeklyPlanner.tsx": "855898519d34118f65e8107153b9a93374e02362",
            "src/context/AppContext.tsx": "f0558df8b5f502a086611bf68feafc3d5d7f9700",
            "src/hooks/useEducationLevelPortal.ts": "ad5f358521823f51943ab7249b0e3c69e288229a",
            "src/repositories/supabase/SupabaseDataStore.ts": "a586001b17c0fe26a14bc63af4eaee51c82babef",
            "src/repositories/supabase/TestHomeworkRepository.ts": "ddfc7d093f8a9ced788bb219ccb52d9804c9541a",
            "src/types.ts": "bb9cbab2fbe0ecbc49c4dddc756e7cd017a1e992",
            "src/utils/educationLevel.ts": "577a2edbb9f6c2c4be2ef89da2c3d2774fdb7fee",
            "src/utils/taskAssignmentEditLock.ts": "2952f8f45b542d31d1bf5bac0e4d2147cc9efc55",
            "src/utils/testHomeworkMetrics.ts": "491cdb990be9ac3821b70f982b576ab7c57554d3"
        }
    ]
}


if __name__ == "__main__":
    try:
        main()
    except HTTPError as exc:
        raise SystemExit(f"Vercel erişim hatası {exc.code}") from None
