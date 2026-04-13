#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
完整流程测试 - ASR + 字幕变色 + 导演策略
使用 TeleAI ASR + MiniMax M2.7
"""
import sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import json
import requests

# 配置
ASR_RESULT = "大家好。大家好，我是燕律师。最近看守所里多了不少年轻人，尤其是00后，很多都因为不懂法贪小便宜，拆了本来可以避开的坑。这里就有三个坑，家长一定要反复提醒孩子，千万要避开。第一个坑是帮人转账刷脸。朋友一句，帮个小忙。转个账，刷个脸，你以为是人情，其实可能就是在帮犯罪分子洗钱。一旦涉案金额达标，就可能构成刑事犯罪。严重的要判三年以上有期徒刑，青春直接毁在仗义上。第二个坑，找工作误入诈骗公司，有些所谓的理财公司招聘时吹的天花乱坠，实际上干的全是骗人的勾当，很多年轻人直。接就被抓，才知道自己成了诈骗链条的一环，才知道自己成了诈骗链条的一环，稀里糊涂就犯了罪。第三个坑，出借出售两卡一证，自己的银行卡、手机卡、身份证，绝对不能借，更不能卖。千万别为了几千元的好处费就松口。骗子拿你的卡去洗钱、走赃款，你直接就成了共犯，要承担连带责任。人生的路还长，别让一时的糊涂，一点小利毁了自己的未来。记住，银行卡、手机卡、身份证三不见，找工作多核实帮人帮帮人忙，多留心，守住法律底线，才是对自己最好的保护。"

MINIMAX_API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs"
MINIMAX_BASE_URL = "https://api.minimaxi.com/anthropic"
MINIMAX_MODEL = "MiniMax-M2.7-highspeed"

def call_minimax(prompt):
    """调用 MiniMax M2.7 模型"""
    print(f"  URL: {MINIMAX_BASE_URL}/v1/messages")
    print(f"  Model: {MINIMAX_MODEL}")
    
    try:
        response = requests.post(
            f"{MINIMAX_BASE_URL}/v1/messages",
            headers={
                'Content-Type': 'application/json',
                'x-api-key': MINIMAX_API_KEY,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
            },
            json={
                'model': MINIMAX_MODEL,
                'max_tokens': 4096,
                'messages': [{'role': 'user', 'content': prompt}]
            },
            timeout=60
        )
        
        print(f"  Status: {response.status_code}")
        
        if response.ok:
            data = response.json()
            print(f"  Response keys: {list(data.keys())}")
            content = data.get('content', [])
            if content and len(content) > 0:
                return content[0].get('text', '')
            return None
        else:
            print(f"  Error: {response.text[:200]}")
            return None
    except Exception as e:
        print(f"  Exception: {e}")
        return None

def main():
    print("=" * 60)
    print("完整流程测试 - ASR + 字幕变色 + 导演策略")
    print("=" * 60)
    
    print(f"\n[ASR 结果] ({len(ASR_RESULT)} 字符)")
    print("-" * 40)
    print(ASR_RESULT[:200] + "...")
    
    # 步骤1: 字幕变色处理
    print("\n\n" + "=" * 60)
    print("步骤1: 字幕变色处理")
    print("=" * 60)
    
    highlight_prompt = f"""你是一个专业的视频剪辑字幕处理专家。

## 任务
分析以下字幕内容，识别需要高亮的重点词汇。

## 燕律模板高亮规则
- 重点词：使用 #ffde00（黄色）高亮
- 法律关键词：如"犯罪"、"刑事"、"有期徒刑"、"诈骗"、"共犯"等
- 警告提醒词：如"坑"、"千万别"、"绝对不能"等

## 字幕内容
{ASR_RESULT}

## 输出要求
输出JSON格式：
{{
  "highlighted_segments": [
    {{
      "original": "原句",
      "highlighted": "<yellow>高亮文本</yellow>",
      "keywords": ["关键词1", "关键词2"],
      "color": "#ffde00"
    }}
  ],
  "total_segments": 5,
  "highlight_count": 10,
  "key_highlights": ["坑", "犯罪", "刑事", "诈骗", "共犯", "绝对不能", "千万别"]
}}

请直接输出JSON，不要有其他内容。"""

    print("\n正在调用 MiniMax M2.7 模型...")
    result1 = call_minimax(highlight_prompt)
    
    if result1:
        print("\n[字幕变色结果]")
        print(result1[:500] if len(result1) > 500 else result1)
    else:
        print("[ERROR] API 调用失败")
    
    # 步骤2: 导演策略生成
    print("\n\n" + "=" * 60)
    print("步骤2: 导演策略生成")
    print("=" * 60)
    
    director_prompt = f"""你是一个专业的视频剪辑导演。

## 任务
基于字幕内容，生成专业的剪辑策略。

## 视频信息
- 时长：约 45 秒
- 主题：法律科普 - 三个法律陷阱
- 目标观众：家长和年轻人

## 字幕内容
{ASR_RESULT}

## 燕律模板规范
- 重点字颜色：#ffde00（黄色）
- 正文字幕颜色：#FFFFFF（白色）
- BGM音量：-15——-18dB

## 输出要求
输出JSON格式：
{{
  "剪辑节奏": "快节奏/中等节奏 + 理由",
  "重点片段": [1, 3, 5],  // 片段索引
  "剪辑风格": "风格描述",
  "配乐建议": "配乐风格建议",
  "字幕处理策略": {{
    "需要变色的词": ["坑", "犯罪", "诈骗"],
    "变色方案": {{"坑": "#ffde00", "犯罪": "#ffde00"}}
  }},
  "转场建议": ["闪黑", "溶解"],
  "总时长预估": "40-45秒"
}}

请直接输出JSON，不要有其他内容。"""

    print("\n正在调用 MiniMax M2.7 模型...")
    result2 = call_minimax(director_prompt)
    
    if result2:
        print("\n[导演策略结果]")
        print(result2[:800] if len(result2) > 800 else result2)
    else:
        print("[ERROR] API 调用失败")
    
    # 保存结果
    full_result = {
        "asr_text": ASR_RESULT,
        "subtitle_highlighting": result1,
        "director_strategy": result2
    }
    
    with open('verification/full_pipeline_result.json', 'w', encoding='utf-8') as f:
        json.dump(full_result, f, ensure_ascii=False, indent=2)
    
    print("\n\n" + "=" * 60)
    print("完整流程测试完成!")
    print("结果已保存到: verification/full_pipeline_result.json")
    print("=" * 60)

if __name__ == "__main__":
    main()
