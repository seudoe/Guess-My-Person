import { log } from 'console';
import fs from 'fs'


async function getMainImage(pageTitle) {
    const baseUrl = "https://en.wikipedia.org/w/api.php";
    const params = new URLSearchParams({
        action: "query",
        prop: "pageimages",
        piprop: "original",
        titles: pageTitle,
        format: "json",
        formatversion: "2"
        // Note: 'origin: "*"' is deleted here because you are running in Node.js, not a browser.
    });

    try {
        const response = await fetch(`${baseUrl}?${params.toString()}`, {
            method: "GET",
            headers: {
                // 1. Tell Wikipedia who is making the request (Crucial for Node.js)
                "User-Agent": "MyImageFetcherBot/1.0 (contact@example.com)",
                // 2. Explicitly ask for a JSON response
                "Accept": "application/json"
            }
        });

        // Fail-safe: Check if the response is actually HTML before parsing it as JSON
        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
            const textError = await response.text();
            console.error("Server returned non-JSON data. First 200 chars:", textError.slice(0, 200));
            return null;
        }

        const data = await response.json();
        const page = data.query?.pages?.[0];
        
        if (page && page.original) {
            return page.original.source;
        } else {
            return "No image found or page does not exist.";
        }
    } catch (error) {
        console.error("Error fetching from Wikipedia API:", error);
        return null;
    }
}

// Example Execution
getMainImage("Albert Einstein").then(url => console.log(url));


// Example Usage:
getMainImage("Albert Einstein").then(url => console.log(url));

let data
try{
    const db = fs.readFileSync('db.json')
    data = JSON.parse(db)
} catch(err){
    log(err)
}

log(data)