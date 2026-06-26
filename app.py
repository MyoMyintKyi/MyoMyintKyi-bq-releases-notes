import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Simple in-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600  # 10 minutes cache duration

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_text(text):
    if not text:
        return ""
    # Normalize whitespaces and clean newlines
    lines = [line.strip() for line in text.splitlines()]
    return " ".join([l for l in lines if l])

def parse_release_notes():
    try:
        response = requests.get(FEED_URL, headers={"User-Agent": "BigQueryReleaseNotesExplorer/1.0"}, timeout=15)
        if response.status_code != 200:
            return None, f"Failed to fetch feed, status code: {response.status_code}"
        
        root = ET.fromstring(response.content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        feed_title = root.find('atom:title', ns)
        feed_title_text = feed_title.text if feed_title is not None else "BigQuery Release Notes"
        
        entries = []
        
        for entry_el in root.findall('atom:entry', ns):
            title = entry_el.find('atom:title', ns)
            date_str = title.text if title is not None else "Unknown Date"
            
            id_el = entry_el.find('atom:id', ns)
            entry_id = id_el.text if id_el is not None else ""
            
            updated_el = entry_el.find('atom:updated', ns)
            updated_time = updated_el.text if updated_el is not None else ""
            
            link_el = entry_el.find('atom:link[@rel="alternate"]', ns)
            alternate_link = link_el.attrib.get('href') if link_el is not None else ""
            
            content_el = entry_el.find('atom:content', ns)
            content_html = content_el.text if content_el is not None else ""
            
            # Parse individual items in the content
            soup = BeautifulSoup(content_html, 'html.parser')
            
            items = []
            current_type = "General"
            current_content = []
            
            # Find and structure items by h3 sections
            # Google release notes structure: <h3>[Type]</h3> <p>content</p> ...
            # Wait, there could be direct text or other tags. We group them.
            for child in soup.contents:
                if child.name == 'h3':
                    if current_content:
                        html_snippet = "".join(str(c) for c in current_content)
                        clean_item_text = BeautifulSoup(html_snippet, 'html.parser').get_text()
                        items.append({
                            "type": current_type,
                            "html": html_snippet,
                            "text": clean_text(clean_item_text)
                        })
                        current_content = []
                    current_type = child.get_text().strip()
                elif child.name:
                    current_content.append(child)
            
            # Append last section
            if current_content:
                html_snippet = "".join(str(c) for c in current_content)
                clean_item_text = BeautifulSoup(html_snippet, 'html.parser').get_text()
                items.append({
                    "type": current_type,
                    "html": html_snippet,
                    "text": clean_text(clean_item_text)
                })
            
            # If no items were parsed but there is HTML content, capture it all as General
            if not items and content_html.strip():
                clean_item_text = BeautifulSoup(content_html, 'html.parser').get_text()
                items.append({
                    "type": "General",
                    "html": content_html,
                    "text": clean_text(clean_item_text)
                })
            
            # Add unique IDs and format items
            formatted_items = []
            for idx, item in enumerate(items):
                item_id = f"{entry_id}-item-{idx}"
                formatted_items.append({
                    "id": item_id,
                    "type": item["type"],
                    "html": item["html"],
                    "text": item["text"]
                })
            
            entries.append({
                "id": entry_id,
                "date": date_str,
                "updated": updated_time,
                "link": alternate_link,
                "items": formatted_items
            })
            
        return {
            "title": feed_title_text,
            "entries": entries,
            "last_fetched": time.time()
        }, None
        
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not cache["data"] or (current_time - cache["last_fetched"] > CACHE_DURATION):
        data, err = parse_release_notes()
        if err:
            return jsonify({"error": err}), 500
        cache["data"] = data
        cache["last_fetched"] = current_time
    
    return jsonify(cache["data"])

if __name__ == '__main__':
    import os
    import socket

    def get_free_port(start_port):
        port = start_port
        while True:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                try:
                    s.bind(('127.0.0.1', port))
                    return port
                except OSError:
                    port += 1

    # Use PORT env variable if available, otherwise find a free port starting at 8080
    env_port = os.environ.get('PORT')
    if env_port:
        port = int(env_port)
    else:
        port = get_free_port(8080)
        
    print(f"Starting server on port {port}...")
    app.run(debug=True, port=port)
