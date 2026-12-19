"""Run as python3 -B tests/model_routes.py. No credentials or network required."""
import json
import pathlib
import sys
import unittest
from unittest.mock import patch

BASE = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE / 'release'))
import server

DEFAULT = 'deepseek-v4.1-flash-1214'
ALT = 'qwen4-max'
PREVIEW = '虚构项目，请核对建议的验收方式。'

class ModelRequestTests(unittest.TestCase):
    def request(self, mode, **kw):
        return server.process(dict(mode=mode, approved=True, text=PREVIEW, **kw))

    def test_default(self):
        self.assertEqual(server.PLANNER, DEFAULT)
        self.assertEqual(server.CHECKER, DEFAULT)
        for mode in ('ask', 'check', 'plan'):
            with self.subTest(mode=mode), patch.object(server, 'run') as run:
                run.return_value = ('请检查验收记录。', DEFAULT)
                if mode == 'plan':
                    with self.assertRaises(server.Problem):
                        self.request(mode)  # Plain text must not replace a validated plan.
                else:
                    self.assertEqual(self.request(mode)['model'], DEFAULT)
                self.assertEqual(run.call_args.args[0], DEFAULT)
                self.assertEqual(run.call_args.args[2], PREVIEW)

    def test_manual_override_applies_to_one_review_only(self):
        for mode in ('ask','check'):
            with self.subTest(mode=mode), patch.object(server,'run',side_effect=lambda m,*_ : ('测试反馈', m)) as run:
                self.assertEqual(self.request(mode, model=ALT)['model'], ALT)
                self.assertEqual(self.request(mode)['model'], DEFAULT)
                self.assertEqual(run.call_count, 2)

    def test_confirmation_and_model_guards(self):
        with patch.object(server, 'run') as run:
            for extra in ({'approved':False}, {'approved':1}, {'text':'请勿发送含联系人信息的示例 test@example.invalid'},
                          {'model':'unconfigured'}, {'model':None}, {'model':ALT,'mode':'plan'}):
                with self.assertRaises(server.Problem):
                    server.process({**dict(mode='ask',approved=True,text=PREVIEW),**extra})
            run.assert_not_called()

    def test_replay_is_unchanged(self):
        replay = json.loads((BASE/'src/final-replay.json').read_text())
        self.assertIn('review', replay)
        self.assertIn("reviewModel='Qwen4 Max 实测'", (BASE/'src/advisor.js').read_text())

if __name__ == '__main__':
    unittest.main()
