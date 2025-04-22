// llm-service.js
// This module provides LLM integration for the Regenerative Agent system

const axios = require('axios');
const dotenv = require('dotenv');

dotenv.config();

// LLM Provider configuration
const LLM_API_KEY = process.env.LLM_API_KEY;
const LLM_PROVIDER = process.env.LLM_PROVIDER || 'openai'; // Default to OpenAI, but support other providers
const LLM_MODEL = process.env.LLM_MODEL || 'gpt-4'; // Default model
const LLM_API_URL = process.env.LLM_API_URL || 'https://api.openai.com/v1/chat/completions';
const LLM_TEMPERATURE = parseFloat(process.env.LLM_TEMPERATURE || '0.3');
const LLM_MAX_TOKENS = parseInt(process.env.LLM_MAX_TOKENS || '1024');

class LLMService {
  constructor() {
    this.initializeConfiguration();
  }

  initializeConfiguration() {
    this.config = {
      openai: {
        url: 'https://api.openai.com/v1/chat/completions',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${LLM_API_KEY}`
        },
        formatRequest: this.formatOpenAIRequest.bind(this),
        parseResponse: this.parseOpenAIResponse.bind(this)
      },
      anthropic: {
        url: 'https://api.anthropic.com/v1/messages',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': LLM_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        formatRequest: this.formatAnthropicRequest.bind(this),
        parseResponse: this.parseAnthropicResponse.bind(this)
      },
      // Add other providers as needed
    };
  }

  // Main method for enhancing domain understanding with LLM
  async enhanceDomainUnderstanding(query, domainContext, environmentalContext = {}) {
    try {
      const prompt = this.constructDomainPrompt(query, domainContext, environmentalContext);
      const llmResponse = await this.callLLM(prompt);
      return this.processDomainResponse(llmResponse, domainContext);
    } catch (error) {
      console.error('Error enhancing domain understanding:', error);
      // Fallback to simpler processing if LLM fails
      return {
        enhancedQuery: query,
        insights: [],
        recommendations: [],
        error: error.message
      };
    }
  }

  // Construct a domain-specific prompt
  constructDomainPrompt(query, domainContext, environmentalContext) {
    // Base system prompt that explains the agent's role and capabilities
    const systemPrompt = `You are an expert assistant for a regenerative agent system focusing on ecological and sustainable systems. 
Your role is to enhance understanding in the ${domainContext.name} domain.
Use your expertise to analyze queries, provide insights, and suggest actionable recommendations.
Your responses should be concise, fact-based, and aligned with regenerative principles.`;

    // Domain-specific context
    const domainPrompt = `Domain: ${domainContext.name}
Key concepts: ${domainContext.concepts ? domainContext.concepts.join(', ') : 'Not specified'}
Focus areas: ${domainContext.focusAreas ? domainContext.focusAreas.join(', ') : 'Not specified'}`;

    // Environmental context if available
    let environmentalPrompt = '';
    if (Object.keys(environmentalContext).length > 0) {
      environmentalPrompt = `\nEnvironmental context:
${Object.entries(environmentalContext).map(([key, value]) => {
  if (typeof value === 'object') {
    return `- ${key}: ${JSON.stringify(value)}`;
  }
  return `- ${key}: ${value}`;
}).join('\n')}`;
    }

    // The query and response format instructions
    const queryPrompt = `\nQuery: ${query}

Please provide:
1. Enhanced understanding of the query in the context of ${domainContext.name}
2. Key insights relevant to this query (as a JSON array)
3. Actionable recommendations (as a JSON array with priority levels 1-5)
4. Any connections to other domains that might be relevant

Format your response as valid JSON with the following structure:
{
  "enhancedUnderstanding": "string",
  "insights": ["string", "string", ...],
  "recommendations": [
    {"text": "string", "priority": number, "type": "string"},
    ...
  ],
  "crossDomainConnections": ["domain1", "domain2", ...]
}`;

    return {
      system: systemPrompt,
      domain: domainPrompt,
      environmental: environmentalPrompt,
      query: queryPrompt,
      full: `${systemPrompt}\n\n${domainPrompt}${environmentalPrompt}\n${queryPrompt}`
    };
  }

  // Process the LLM response for domain understanding
  processDomainResponse(llmResponse, domainContext) {
    try {
      // Parse JSON from the response if it's not already an object
      let parsedResponse = typeof llmResponse === 'string' 
        ? JSON.parse(llmResponse) 
        : llmResponse;
      
      // Validate and ensure the response has the expected structure
      if (!parsedResponse.enhancedUnderstanding) {
        throw new Error('Missing enhancedUnderstanding in LLM response');
      }
      
      // Ensure insights and recommendations are arrays
      parsedResponse.insights = Array.isArray(parsedResponse.insights) 
        ? parsedResponse.insights 
        : [];
      
      parsedResponse.recommendations = Array.isArray(parsedResponse.recommendations) 
        ? parsedResponse.recommendations 
        : [];
      
      // Add domain metadata
      return {
        ...parsedResponse,
        domain: domainContext.name,
        timestamp: Date.now()
      };
    } catch (error) {
      console.error('Error processing LLM response:', error);
      // Return a minimal valid structure if parsing fails
      return {
        enhancedUnderstanding: llmResponse.substring(0, 1000),
        insights: [],
        recommendations: [],
        domain: domainContext.name,
        error: error.message,
        timestamp: Date.now()
      };
    }
  }

  // Method for conflict resolution between domains
  async resolveConflicts(conflicts, allRecommendations) {
    try {
      const prompt = this.constructConflictResolutionPrompt(conflicts, allRecommendations);
      const llmResponse = await this.callLLM(prompt);
      return this.processConflictResolution(llmResponse, conflicts);
    } catch (error) {
      console.error('Error resolving conflicts with LLM:', error);
      // Fallback to basic conflict resolution
      return this.fallbackConflictResolution(conflicts, allRecommendations);
    }
  }

  // Construct prompt for conflict resolution
  constructConflictResolutionPrompt(conflicts, allRecommendations) {
    // System prompt explaining the task
    const systemPrompt = `You are an expert in regenerative systems thinking and conflict resolution.
Your task is to analyze conflicts between recommendations from different domains and suggest integrated solutions that respect the underlying principles of all domains involved.
Focus on finding synergies, compromises, or alternative approaches that address the core concerns.`;

    // Format the conflicts for the prompt
    const conflictsDescription = conflicts.map((conflict, index) => {
      const recommendations = conflict.recommendations.map(rec => 
        `Domain: ${rec.domain}, Recommendation: ${JSON.stringify(rec.content)}, Priority: ${rec.priority || 1}`
      ).join('\n    ');
      
      return `Conflict ${index + 1} (${conflict.type}):
    Domains involved: ${conflict.domains.join(', ')}
    Recommendations in conflict:
    ${recommendations}`;
    }).join('\n\n');

    // Instructions for response
    const instructionsPrompt = `Please resolve these conflicts by providing:
1. Analysis of each conflict
2. Integrated recommendations that address the underlying concerns
3. Explanation of why your solution is regenerative and balanced

Format your response as valid JSON with the following structure:
{
  "resolvedRecommendations": [
    {
      "original_conflict_index": number,
      "integrated_recommendation": {
        "text": "string",
        "priority": number,
        "type": "string",
        "domains": ["string", ...]
      },
      "rationale": "string"
    },
    ...
  ],
  "overall_strategy": "string"
}`;

    return {
      system: systemPrompt,
      conflicts: conflictsDescription,
      instructions: instructionsPrompt,
      full: `${systemPrompt}\n\n${conflictsDescription}\n\n${instructionsPrompt}`
    };
  }

  // Process conflict resolution response
  processConflictResolution(llmResponse, conflicts) {
    try {
      let parsedResponse = typeof llmResponse === 'string' 
        ? JSON.parse(llmResponse) 
        : llmResponse;
      
      // Validate and transform into the format expected by the orchestrator
      if (!parsedResponse.resolvedRecommendations || !Array.isArray(parsedResponse.resolvedRecommendations)) {
        throw new Error('Invalid response format from LLM for conflict resolution');
      }
      
      // Transform into the expected format
      return {
        resolvedRecommendations: parsedResponse.resolvedRecommendations.map(item => ({
          domains: item.integrated_recommendation.domains,
          content: {
            text: item.integrated_recommendation.text,
            type: item.integrated_recommendation.type
          },
          priority: item.integrated_recommendation.priority,
          rationale: item.rationale,
          integrated: true
        })),
        strategy: parsedResponse.overall_strategy
      };
    } catch (error) {
      console.error('Error processing conflict resolution:', error);
      return null;
    }
  }

  // Fallback simple conflict resolution if LLM fails
  fallbackConflictResolution(conflicts, allRecommendations) {
    // Simple priority-based resolution
    const resolvedRecs = [...allRecommendations];
    
    for (const conflict of conflicts) {
      // Sort by priority (higher is more important)
      const sortedRecs = conflict.recommendations.sort((a, b) => 
        (b.priority || 1) - (a.priority || 1)
      );
      
      // Keep only the highest priority recommendation
      for (let i = 1; i < sortedRecs.length; i++) {
        const index = resolvedRecs.findIndex(rec => 
          rec.domain === sortedRecs[i].domain && 
          JSON.stringify(rec.content) === JSON.stringify(sortedRecs[i].content)
        );
        
        if (index !== -1) {
          resolvedRecs.splice(index, 1);
        }
      }
    }
    
    return resolvedRecs;
  }

  // Method for integrating environmental sensor data analysis
  async analyzeSensorData(sensorData, sensorType, historicalContext = {}) {
    try {
      const prompt = this.constructSensorAnalysisPrompt(sensorData, sensorType, historicalContext);
      const llmResponse = await this.callLLM(prompt);
      return this.processSensorAnalysisResponse(llmResponse, sensorType);
    } catch (error) {
      console.error('Error analyzing sensor data with LLM:', error);
      // Return basic analysis if LLM fails
      return {
        status: 'unknown',
        insights: [],
        anomalies: [],
        trends: [],
        error: error.message
      };
    }
  }

  // Construct prompt for sensor data analysis
  constructSensorAnalysisPrompt(sensorData, sensorType, historicalContext) {
    const systemPrompt = `You are an expert in environmental monitoring and data analysis for ${sensorType} systems.
Your role is to analyze sensor data, identify patterns, anomalies, and provide insights that could inform regenerative management decisions.
Focus on ecological implications and potential interventions.`;

    // Format the current sensor data
    const sensorDataStr = JSON.stringify(sensorData, null, 2);

    // Format historical context if available
    let historicalPrompt = '';
    if (Object.keys(historicalContext).length > 0) {
      const historicalDataStr = JSON.stringify(historicalContext, null, 2);
      historicalPrompt = `\nHistorical context for comparison:\n${historicalDataStr}`;
    }

    const instructionsPrompt = `Please analyze this ${sensorType} sensor data and provide:
1. Overall status assessment
2. Key insights from the readings
3. Any anomalies or concerning values
4. Trends if historical data is available
5. Recommended monitoring focus going forward

Format your response as valid JSON with the following structure:
{
  "status": "good|concerning|poor|unknown",
  "summary": "string",
  "insights": ["string", ...],
  "anomalies": [
    {"parameter": "string", "value": number, "concern": "string", "threshold": number},
    ...
  ],
  "trends": ["string", ...],
  "monitoring_recommendations": ["string", ...]
}`;

    return {
      system: systemPrompt,
      data: `Current ${sensorType} sensor data:\n${sensorDataStr}`,
      historical: historicalPrompt,
      instructions: instructionsPrompt,
      full: `${systemPrompt}\n\nCurrent ${sensorType} sensor data:\n${sensorDataStr}${historicalPrompt}\n\n${instructionsPrompt}`
    };
  }

  // Process sensor analysis response
  processSensorAnalysisResponse(llmResponse, sensorType) {
    try {
      let parsedResponse = typeof llmResponse === 'string' 
        ? JSON.parse(llmResponse) 
        : llmResponse;
      
      // Validate basic structure
      if (!parsedResponse.status || !parsedResponse.summary) {
        throw new Error('Missing required fields in sensor analysis response');
      }
      
      // Ensure arrays are properly initialized
      parsedResponse.insights = Array.isArray(parsedResponse.insights) ? parsedResponse.insights : [];
      parsedResponse.anomalies = Array.isArray(parsedResponse.anomalies) ? parsedResponse.anomalies : [];
      parsedResponse.trends = Array.isArray(parsedResponse.trends) ? parsedResponse.trends : [];
      parsedResponse.monitoring_recommendations = Array.isArray(parsedResponse.monitoring_recommendations) ? 
        parsedResponse.monitoring_recommendations : [];
      
      // Add metadata
      return {
        ...parsedResponse,
        sensorType,
        timestamp: Date.now(),
        analysisType: 'llm-enhanced'
      };
    } catch (error) {
      console.error('Error processing sensor analysis response:', error);
      return {
        status: 'unknown',
        summary: 'Error processing LLM analysis',
        insights: [],
        anomalies: [],
        trends: [],
        monitoring_recommendations: [],
        sensorType,
        timestamp: Date.now(),
        error: error.message
      };
    }
  }

  // Generic method to call the LLM API
  async callLLM(prompt) {
    const provider = this.config[LLM_PROVIDER];
    
    if (!provider) {
      throw new Error(`Unsupported LLM provider: ${LLM_PROVIDER}`);
    }
    
    try {
      const requestData = provider.formatRequest(prompt, LLM_MODEL, LLM_TEMPERATURE, LLM_MAX_TOKENS);
      
      const response = await axios.post(
        provider.url,
        requestData,
        { headers: provider.headers }
      );
      
      return provider.parseResponse(response.data);
    } catch (error) {
      console.error('Error calling LLM API:', error.response?.data || error.message);
      throw new Error(`LLM API error: ${error.message}`);
    }
  }

  // Format request for OpenAI
  formatOpenAIRequest(prompt, model, temperature, maxTokens) {
    // Construct messages array for ChatGPT
    const messages = [
      { role: 'system', content: prompt.system },
      { role: 'user', content: `${prompt.domain}${prompt.environmental}\n${prompt.query}` }
    ];
    
    return {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      top_p: 1,
      frequency_penalty: 0,
      presence_penalty: 0
    };
  }

  // Parse response from OpenAI
  parseOpenAIResponse(data) {
    if (!data.choices || data.choices.length === 0) {
      throw new Error('Invalid response from OpenAI API');
    }
    
    return data.choices[0].message.content;
  }

  // Format request for Anthropic
  formatAnthropicRequest(prompt, model, temperature, maxTokens) {
    return {
      model,
      messages: [
        { role: 'user', content: prompt.full }
      ],
      max_tokens: maxTokens,
      temperature
    };
  }

  // Parse response from Anthropic
  parseAnthropicResponse(data) {
    if (!data.content || data.content.length === 0) {
      throw new Error('Invalid response from Anthropic API');
    }
    
    return data.content[0].text;
  }
}

module.exports = { LLMService };