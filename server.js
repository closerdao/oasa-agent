// server.js - Regenerative Agent Koa Server with LLM Integration
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const logger = require('koa-logger');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

// Import LLM service and enhanced components
const { LLMService } = require('./llm-service');
const {
    EnhancedDomainOrchestrator,
    EnhancedSensorInterface,
    EnhancedWaterDomain
} = require('./llm-integration');

// Load environment variables
dotenv.config();

// MongoDB connection string
const DATABASE_URL = process.env.DATABASE_URL || 'mongodb://localhost:27017/regenerative-agent';

// Initialize Koa app
const app = new Koa();
const router = new Router();
const port = process.env.PORT || 3000;

// MongoDB Schema Definitions
const knowledgeSchema = new mongoose.Schema({
    domain: { type: String, required: true, index: true },
    key: { type: String, required: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    temporalContext: mongoose.Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now }
}, { timestamps: true });

const temporalPatternSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    pattern: [String],
    duration: Number,
    description: String
}, { timestamps: true });

const episodeSchema = new mongoose.Schema({
    action: { type: String, required: true },
    domains: [String],
    outcome: mongoose.Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now }
}, { timestamps: true });

const sensorDataSchema = new mongoose.Schema({
    sensorId: { type: String, required: true, index: true },
    type: { type: String, index: true },
    location: mongoose.Schema.Types.Mixed,
    data: mongoose.Schema.Types.Mixed,
    processed: mongoose.Schema.Types.Mixed,
    insights: mongoose.Schema.Types.Mixed,
    llmEnhanced: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now }
}, { timestamps: true });

// Create MongoDB models
const Knowledge = mongoose.model('Knowledge', knowledgeSchema);
const TemporalPattern = mongoose.model('TemporalPattern', temporalPatternSchema);
const Episode = mongoose.model('Episode', episodeSchema);
const SensorData = mongoose.model('SensorData', sensorDataSchema);

// MongoDB-based Memory System
class MemorySystem {
    constructor() {
        // No need to initialize storage objects - we'll use MongoDB
    }

    async storeKnowledge(domain, key, value, temporalContext = null) {
        try {
            // Upsert knowledge (update if exists, insert if not)
            await Knowledge.findOneAndUpdate(
                { domain, key },
                { domain, key, value, temporalContext, timestamp: Date.now() },
                { upsert: true, new: true }
            );
            return true;
        } catch (error) {
            console.error('Error storing knowledge:', error);
            return false;
        }
    }

    async retrieveKnowledge(domain, key, temporalContext = null) {
        try {
            const knowledge = await Knowledge.findOne({ domain, key });

            if (!knowledge) return null;

            // If temporal context is specified, check if the knowledge is relevant
            if (temporalContext && knowledge.temporalContext) {
                if (!this.isTemporallyRelevant(knowledge.temporalContext, temporalContext)) {
                    return { value: knowledge.value, note: "Warning: Temporal context mismatch" };
                }
            }

            return knowledge.value;
        } catch (error) {
            console.error('Error retrieving knowledge:', error);
            return null;
        }
    }

    async retrieveDomainKnowledge(domain) {
        try {
            const knowledgeItems = await Knowledge.find({ domain });
            const result = {};

            knowledgeItems.forEach(item => {
                result[item.key] = item.value;
            });

            return result;
        } catch (error) {
            console.error('Error retrieving domain knowledge:', error);
            return {};
        }
    }

    async recordEpisode(action, domains, outcome, timestamp = Date.now()) {
        try {
            await Episode.create({
                action,
                domains,
                outcome,
                timestamp
            });
            return true;
        } catch (error) {
            console.error('Error recording episode:', error);
            return false;
        }
    }

    isTemporallyRelevant(knowledgeContext, queryContext) {
        // Simple implementation: check if seasons match, or if knowledge is seasonal-agnostic
        if (!knowledgeContext.season || !queryContext.season) return true;
        return knowledgeContext.season === queryContext.season;
    }

    async registerTemporalPattern(name, pattern, duration, description) {
        try {
            await TemporalPattern.findOneAndUpdate(
                { name },
                { name, pattern, duration, description },
                { upsert: true, new: true }
            );
            return true;
        } catch (error) {
            console.error('Error registering temporal pattern:', error);
            return false;
        }
    }

    async getTemporalPatterns() {
        try {
            return await TemporalPattern.find({});
        } catch (error) {
            console.error('Error getting temporal patterns:', error);
            return [];
        }
    }
}

// Basic Translation Layer (will be enhanced with LLM)
class TranslationLayer {
    constructor(domainOrchestrator) {
        this.domainOrchestrator = domainOrchestrator;
    }

    async processQuery(query, environmentalContext = {}) {
        // Process the query and return a response
        const domains = this.detectRelevantDomains(query);

        const response = await this.domainOrchestrator.processDomainQuery(query, domains, environmentalContext);

        return this.formatResponse(response, domains);
    }

    detectRelevantDomains(query) {
        const domains = [];
        const queryLower = query.toLowerCase();

        // Simple keyword matching - would be ML-based in a full implementation
        if (queryLower.includes('water') ||
            queryLower.includes('river') ||
            queryLower.includes('lake') ||
            queryLower.includes('rain') ||
            queryLower.includes('retention')) {
            domains.push('water');
        }

        if (queryLower.includes('species') ||
            queryLower.includes('biodiversity') ||
            queryLower.includes('ecosystem') ||
            queryLower.includes('forest')) {
            domains.push('biodiversity');
        }

        if (queryLower.includes('decision') ||
            queryLower.includes('governance') ||
            queryLower.includes('stakeholder') ||
            queryLower.includes('community')) {
            domains.push('governance');
        }

        if (queryLower.includes('finance') ||
            queryLower.includes('investment') ||
            queryLower.includes('economic') ||
            queryLower.includes('capital')) {
            domains.push('financial');
        }

        // If no domains were detected, consider all domains
        if (domains.length === 0) {
            domains.push('water'); // Default to water for this simplified example
            // In a complete implementation, we would include all domains here
        }

        return domains;
    }

    formatResponse(response, domains) {
        // Basic implementation - in a full system this would be more sophisticated
        let formattedResponse = {
            message: response.message || "No specific message provided",
            insights: response.insights || [],
            recommendations: response.recommendations || [],
            domains: domains,
            timestamp: Date.now()
        };

        return formattedResponse;
    }

    translateEnvironmentalData(sensorData) {
        // Convert raw sensor data into meaningful insights
        const insights = {};

        if (sensorData.water) {
            insights.water = {
                status: this.interpretWaterData(sensorData.water),
                data: sensorData.water
            };
        }

        if (sensorData.biodiversity) {
            insights.biodiversity = {
                status: this.interpretBiodiversityData(sensorData.biodiversity),
                data: sensorData.biodiversity
            };
        }

        return insights;
    }

    interpretWaterData(data) {
        // Simplified water data interpretation
        // In the enhanced version, this would use LLM analysis
        return data.status || data.qualityAssessment || "Unknown";
    }

    interpretBiodiversityData(data) {
        // Simplified biodiversity data interpretation
        return data.status || "Unknown";
    }
}

// Initialize the agent
const initializeAgent = async () => {
    try {
        // Create the LLM service
        console.log('Initializing LLM service...');
        const llmService = new LLMService();

        // Create the memory system
        console.log('Setting up memory system...');
        const memory = new MemorySystem();

        // Initialize temporal patterns
        await memory.registerTemporalPattern(
            'seasonal_cycle',
            ['winter', 'spring', 'summer', 'fall'],
            365 * 24 * 60 * 60 * 1000, // 1 year in milliseconds
            'Annual seasonal cycle affecting ecosystems and natural processes'
        );

        await memory.registerTemporalPattern(
            'diurnal_cycle',
            ['dawn', 'day', 'dusk', 'night'],
            24 * 60 * 60 * 1000, // 24 hours in milliseconds
            'Daily cycle affecting animal behavior and plant processes'
        );

        // Create the enhanced domain orchestrator with LLM
        console.log('Creating enhanced domain orchestrator...');
        const orchestrator = new EnhancedDomainOrchestrator(memory, llmService);

        // Create the translation layer
        const translator = new TranslationLayer(orchestrator);

        // Create enhanced domain modules with LLM
        console.log('Initializing domain modules...');
        const waterDomain = new EnhancedWaterDomain(memory, llmService);

        // Initialize domain knowledge bases
        await waterDomain.initializeKnowledgeBase();

        // Register domains with orchestrator
        orchestrator.registerDomain('water', waterDomain);

        // Create enhanced sensor interface with LLM
        console.log('Setting up sensor interface...');
        const sensorInterface = new EnhancedSensorInterface(translator, llmService);

        console.log('Agent initialization complete with LLM enhancement');

        return {
            memory,
            orchestrator,
            translator,
            sensorInterface,
            domains: {
                water: waterDomain
                // Other domains would be added here in a complete implementation
            },
            llmService
        };
    } catch (error) {
        console.error('Error initializing agent:', error);
        throw error;
    }
};

// Store the initialized agent
let agent;

// API Routes using Koa Router

// Query the agent
router.post('/api/query', async (ctx) => {
    try {
        const { query, environmentalContext } = ctx.request.body;

        if (!query) {
            ctx.status = 400;
            ctx.body = { error: 'Query is required' };
            return;
        }

        console.log(`Processing query: "${query}"`);
        const response = await agent.translator.processQuery(query, environmentalContext || {});
        ctx.body = response;
    } catch (error) {
        console.error('Error processing query:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error processing query',
            message: error.message
        };
    }
});

// Sensor data input endpoint
router.post('/api/sensor-data', async (ctx) => {
    try {
        const { sensorId, data, location, timestamp } = ctx.request.body;

        if (!sensorId || !data) {
            ctx.status = 400;
            ctx.body = { error: 'Sensor ID and data are required' };
            return;
        }

        console.log(`Processing sensor data from ${sensorId}`);
        const processedData = await agent.sensorInterface.processSensorData(
            sensorId,
            data,
            location,
            timestamp || Date.now()
        );

        // Store the sensor data in MongoDB
        await SensorData.create({
            sensorId,
            type: processedData.sensorType,
            location,
            data,
            processed: processedData.processed,
            insights: processedData.insights,
            llmEnhanced: processedData.processed.llmEnhanced || false,
            timestamp: timestamp || Date.now()
        });

        ctx.body = {
            success: true,
            sensorId,
            processedData
        };
    } catch (error) {
        console.error('Error processing sensor data:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error processing sensor data',
            message: error.message
        };
    }
});

// Get agent insights
router.get('/api/insights', async (ctx) => {
    try {
        const { domain, timeframe } = ctx.query;

        let insights = [];

        if (domain && agent.domains[domain]) {
            insights = await agent.domains[domain].getInsights(timeframe);
        } else {
            // Get insights from all domains
            for (const domainName in agent.domains) {
                const domainInsights = await agent.domains[domainName].getInsights(timeframe);
                insights = [...insights, ...domainInsights.map(insight => ({
                    ...insight,
                    domain: domainName
                }))];
            }
        }

        ctx.body = { insights };
    } catch (error) {
        console.error('Error fetching insights:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error fetching insights',
            message: error.message
        };
    }
});

// Get knowledge from memory
router.get('/api/knowledge', async (ctx) => {
    try {
        const { domain, key } = ctx.query;

        if (!domain) {
            ctx.status = 400;
            ctx.body = { error: 'Domain is required' };
            return;
        }

        let knowledge;

        if (key) {
            // Get specific knowledge item
            knowledge = await agent.memory.retrieveKnowledge(domain, key);
        } else {
            // Get all knowledge for domain
            knowledge = await agent.memory.retrieveDomainKnowledge(domain);
        }

        ctx.body = { knowledge };
    } catch (error) {
        console.error('Error fetching knowledge:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error fetching knowledge',
            message: error.message
        };
    }
});

// Store knowledge in memory
router.post('/api/knowledge', async (ctx) => {
    try {
        const { domain, key, value, temporalContext } = ctx.request.body;

        if (!domain || !key || value === undefined) {
            ctx.status = 400;
            ctx.body = { error: 'Domain, key, and value are required' };
            return;
        }

        const result = await agent.memory.storeKnowledge(domain, key, value, temporalContext);

        ctx.body = {
            success: result,
            domain,
            key
        };
    } catch (error) {
        console.error('Error storing knowledge:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error storing knowledge',
            message: error.message
        };
    }
});

// Get recent sensor data
router.get('/api/sensor-data/:sensorId', async (ctx) => {
    try {
        const { sensorId } = ctx.params;
        const { limit } = ctx.query;

        if (!sensorId) {
            ctx.status = 400;
            ctx.body = { error: 'Sensor ID is required' };
            return;
        }

        const limitVal = limit ? parseInt(limit) : 10;

        const data = await SensorData.find({ sensorId })
            .sort({ timestamp: -1 })
            .limit(limitVal);

        ctx.body = { data };
    } catch (error) {
        console.error('Error fetching sensor data:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error fetching sensor data',
            message: error.message
        };
    }
});

// Get temporal patterns
router.get('/api/temporal-patterns', async (ctx) => {
    try {
        const patterns = await agent.memory.getTemporalPatterns();
        ctx.body = { patterns };
    } catch (error) {
        console.error('Error fetching temporal patterns:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error fetching temporal patterns',
            message: error.message
        };
    }
});

// Add a direct LLM analysis endpoint
router.post('/api/llm/analyze', async (ctx) => {
    try {
        const { text, context, domain } = ctx.request.body;

        if (!text) {
            ctx.status = 400;
            ctx.body = { error: 'Text for analysis is required' };
            return;
        }

        // Create domain context
        const domainContext = {
            name: domain || 'general',
            // Get domain concepts if a domain is specified
            concepts: domain ? await agent.memory.retrieveKnowledge(domain, 'key_concepts') : [],
            focusAreas: domain ? await agent.memory.retrieveKnowledge(domain, 'focus_areas') : []
        };

        // Call LLM service directly
        const llmAnalysis = await agent.llmService.enhanceDomainUnderstanding(
            text,
            domainContext,
            context || {}
        );

        ctx.body = {
            analysis: llmAnalysis,
            domain: domain || 'general',
            timestamp: Date.now()
        };
    } catch (error) {
        console.error('Error performing LLM analysis:', error);
        ctx.status = 500;
        ctx.body = {
            error: 'Error performing LLM analysis',
            message: error.message
        };
    }
});

// Health check endpoint
router.get('/health', async (ctx) => {
    try {
        // Check MongoDB connection
        const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

        // Check if LLM service is available
        let llmStatus = 'unknown';
        try {
            // Simple ping to LLM service
            if (agent.llmService) {
                // Make a very simple call to the LLM
                const prompt = {
                    system: "Respond with 'ok' if you can read this.",
                    full: "Respond with 'ok' if you can read this."
                };
                const llmResponse = await agent.llmService.callLLM(prompt);
                llmStatus = llmResponse && llmResponse.toLowerCase().includes('ok') ? 'available' : 'error';
            }
        } catch (error) {
            console.error('LLM health check failed:', error);
            llmStatus = 'error';
        }

        ctx.body = {
            status: 'ok',
            timestamp: new Date(),
            database: dbStatus,
            llm: llmStatus,
            provider: process.env.LLM_PROVIDER || 'none',
            domains: agent ? Object.keys(agent.domains) : []
        };
    } catch (error) {
        console.error('Health check failed:', error);
        ctx.status = 500;
        ctx.body = {
            status: 'error',
            message: error.message
        };
    }
});

// Connect to MongoDB and start the server
const startServer = async () => {
    try {
        // Connect to MongoDB
        console.log(`Connecting to MongoDB at ${DATABASE_URL}`);
        await mongoose.connect(DATABASE_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true
        });
        console.log('Connected to MongoDB successfully');

        // Initialize the agent
        console.log('Initializing the Regenerative Agent with LLM...');
        agent = await initializeAgent();
        console.log('Agent initialized successfully');

        // Set up middleware
        app.use(logger());
        app.use(cors());
        app.use(bodyParser());

        // Set up routes
        app.use(router.routes());
        app.use(router.allowedMethods());

        // Start the server
        app.listen(port, () => {
            console.log(`Regenerative Agent server running on port ${port}`);
            console.log(`LLM Provider: ${process.env.LLM_PROVIDER || 'not configured'}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

startServer();

// Error handling for MongoDB connection
mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err);
});

mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
});

// Graceful shutdown
const gracefulShutdown = async () => {
    try {
        console.log('Shutting down gracefully...');
        await mongoose.connection.close();
        console.log('MongoDB connection closed');
        process.exit(0);
    } catch (error) {
        console.error('Error during shutdown:', error);
        process.exit(1);
    }
};

// Listen for termination signals
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

// Export for testing
module.exports = app;