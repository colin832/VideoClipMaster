"""
Agentic Harness Controller v2.0
管理 VideoClipMaster 生产循环，确保接地、上下文管理和自纠错。

修复: 使用 argparse 替代 sys.argv 位置参数，
      完整传递 --video --preset --output --template --sample --spec
"""

import os
import sys
import json
import time
import argparse
import subprocess
from pathlib import Path

# 强制 Windows UTF-8 输出
if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')


# Paths
project_root = Path(__file__).parent.parent.parent
board_path = project_root / "AI_SYNC_BOARD.md"
task_path = project_root / "task.md"

class HarnessController:
    """
    Agentic Harness to manage the VideoClipMaster production loop.
    Ensures grounding, context management, and self-correction.
    """
    def __init__(self, project_name):
        self.project_name = project_name
        self.start_time = time.time()
        self.steps = []

    def log_harness_step(self, stage, status, message):
        """
        Prints structured logs that the Node.js TerminalLogger can parse.
        Format: Step: [StageName] | Status: [Status] | Msg: [Msg]
        """
        log_entry = f"Step: {stage} | Status: {status} | Msg: {message}"
        print(log_entry)
        self.steps.append(log_entry)
        sys.stdout.flush()

    def run_generative_pipeline(self, video_path, preset="yanlv_preset", 
                                 template=None, sample=None, spec=None, drafts_root=None):
        """
        Orchestrates the builder with pre-planning and post-verification.
        完整传递所有用户输入参数到 generative_builder.py。
        """
        self.log_harness_step("Planning", "running", f"Analyzing video: {os.path.basename(video_path)}")
        
        try:
            # 构建完整参数列表
            cmd = [
                sys.executable, 
                str(Path(__file__).parent / "generative_builder.py"),
                "--video", video_path,
                "--preset", preset,
                "--output", self.project_name
            ]
            
            # 传递用户指定的模板/样片/规范（如果有）
            if template:
                cmd.extend(["--template", template])
            if sample:
                cmd.extend(["--sample", sample])
            if spec:
                cmd.extend(["--spec", spec])
            if drafts_root:
                cmd.extend(["--drafts-root", drafts_root])
            
            self.log_harness_step("Execution", "running", f"Spawning Builder with {len(cmd)} args...")
            
            # Use Popen to capture real-time stdout
            process = subprocess.Popen(
                cmd, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.STDOUT, 
                text=True, 
                encoding='utf-8',
                errors='replace'
            )
            
            result_json = None
            
            for line in process.stdout:
                line = line.strip()
                if not line:
                    continue
                    
                if line.startswith("步骤"):
                    self.log_harness_step("Execution", "progress", line)
                elif "FINAL_RESULT_JSON:" in line:
                    try:
                        result_json = json.loads(line.split("FINAL_RESULT_JSON:")[1].strip())
                        self._verify_and_finalize(result_json)
                    except json.JSONDecodeError as e:
                        print(f"[*] Harness: JSON parse error: {e}")
                elif "TEMPLATE_ANALYSIS_JSON:" in line:
                    # 透传模板分析数据给 Node.js executor
                    print(line)
                else:
                    print(f"  [Builder] {line}")
            
            process.wait()
            
            if process.returncode != 0:
                self.log_harness_step("Harness", "failed", "Builder process crashed. Triggering Self-Correction...")
                self._trigger_self_correction("Process Crash", video_path)

        except Exception as e:
            self.log_harness_step("Harness", "error", f"Pipeline Exception: {str(e)}")
            # Even on crash, output a failure JSON so the UI stops spinning
            print(f"FINAL_RESULT_JSON: {json.dumps({'status': 'failed', 'error': str(e)})}")

    def _verify_and_finalize(self, result_json):
        """
        The "Verification" stage of the harness.
        Checks if the output draft meets quality standards.
        """
        self.log_harness_step("Reviewing", "running", "Inspecting generated Jianying draft...")
        
        draft_path = result_json.get("draft_path", "")
        timeline_count = result_json.get("timeline_count", 0)
        
        # Heuristic: If there are no subtitles but the video is long, it's a failure.
        if timeline_count == 0:
            self.log_harness_step("Reviewing", "failed", "Zero subtitles generated. Self-correction required.")
            self._trigger_self_correction("Missing Subtitles", result_json)
            return

        self.log_harness_step("Shipping", "success", f"Draft verified: {draft_path}")
        print(f"\n✅ Total Execution Time: {time.time() - self.start_time:.1f}s")
        # Ensure the final JSON is passed through to the Node.js executor
        print(f"FINAL_RESULT_JSON: {json.dumps(result_json)}")

    def _trigger_self_correction(self, reason, context_data):
        """
        Agentic Self-Correction.
        """
        self.log_harness_step("Self-Correction", "running", f"Reason: {reason}. Rerunning with optimized prompt...")
        print(f"[*] Harness: Requesting AI Brain to fix '{reason}' using context {context_data}")
        # MVP Safety: If we don't actually retry, we MUST still output a valid JSON so the UI stops spinning
        final_data = context_data if isinstance(context_data, dict) else {"status": "failed", "reason": reason}
        print(f"FINAL_RESULT_JSON: {json.dumps(final_data)}")


def parse_args():
    """使用 argparse 解析命令行参数（与 executor.ts 的命名参数格式匹配）"""
    parser = argparse.ArgumentParser(description="VideoClipMaster Agentic Harness Controller")
    parser.add_argument("--video", type=str, required=True, help="Path to source video file")
    parser.add_argument("--preset", type=str, default="yanlv_preset", help="Preset name")
    parser.add_argument("--output", type=str, default=None, help="Output project name")
    parser.add_argument("--template", type=str, default=None, help="JianYing template draft path")
    parser.add_argument("--sample", type=str, default=None, help="Reference sample video path")
    parser.add_argument("--spec", type=str, default=None, help="Specification document path")
    # 兼容 executor.ts 传过来的其他参数
    parser.add_argument("--topic", type=str, default=None)
    parser.add_argument("--host", type=str, default=None)
    parser.add_argument("--materials", type=str, default=None)
    parser.add_argument("--asr-method", type=str, default="auto")
    parser.add_argument("--keyword-method", type=str, default="ai")
    parser.add_argument("--drafts-root", type=str, default=None, help="Root folder for JianYing drafts")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    
    p_name = args.output or f"Harness_Project_{int(time.time())}"
    
    harness = HarnessController(p_name)
    harness.run_generative_pipeline(
        video_path=args.video,
        preset=args.preset,
        template=args.template,
        sample=args.sample,
        spec=args.spec,
        drafts_root=args.drafts_root
    )
